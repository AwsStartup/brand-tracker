"""Anonymous, bounded adapters. One JSON request/process; no login or media downloads."""
from __future__ import annotations
import argparse
import datetime as dt
import importlib.util
import json
import pathlib
import re
import sys
import threading
import time
from html.parser import HTMLParser
from urllib.parse import urlsplit

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "agent-reach"))
from bridge import post_id

SOURCES = {"youtube", "reddit", "facebook", "threads", "tiktok"}
DOMAINS = {"youtube": "youtube.com", "reddit": "reddit.com", "facebook": "facebook.com",
           "threads": "threads.com", "tiktok": "tiktok.com"}
MODULES = {"ddgs": "ddgs", "youtube-comments": "youtube_comment_downloader", "yt-dlp": "yt_dlp"}

class CrawlError(Exception):
    def __init__(self, code, retry=None): self.code, self.retry = code, retry; super().__init__(code)

class Meter:
    def __init__(self, limit=6, interval=3):
        self.limit, self.interval, self.used, self.next = limit, interval, 0, 0.0
        self.lock, self.terminal = threading.Lock(), None
    def take(self):
        with self.lock:
            if self.terminal: raise self.terminal
            if self.used >= self.limit:
                self.terminal=CrawlError("REQUEST_BUDGET");raise self.terminal
            wait = self.next - time.monotonic()
            if wait > 0: time.sleep(wait)
            self.used += 1; self.next = time.monotonic() + self.interval
    def check(self, status):
        if status==404:
            self.terminal=CrawlError("NOT_FOUND");raise self.terminal
        if status in (401, 403, 429):
            retry=(dt.datetime.now(dt.timezone.utc)+dt.timedelta(seconds=60)).isoformat() if status==429 else None
            self.terminal = CrawlError("RATE_LIMITED" if status == 429 else "SourceAccessDenied",retry)
            raise self.terminal
        if status >= 400: raise CrawlError("UPSTREAM_BROKEN")

def clip(value, maximum): return value[:maximum] if isinstance(value, str) else None
def number(value):
    return int(value) if isinstance(value, (int, float)) and not isinstance(value, bool) and -2147483648 <= value <= 2147483647 else None
def timestamp(value):
    try: return dt.datetime.fromtimestamp(value, dt.timezone.utc).isoformat() if isinstance(value, (int,float)) and 0 <= value < 4102444800 else None
    except (ValueError, OSError, OverflowError): return None
def frame(request): return {"schemaVersion": 1, "source": request.get("source", ""), "operation": request.get("operation", ""), "complete": False}
def content(video, *, cid=None, parent=None, body=None, title=None, author=None, score=None, published=None, reported=None):
    if cid is not None and (not isinstance(cid, str) or not re.fullmatch(r"[A-Za-z0-9_.-]{1,120}", cid)):
        raise CrawlError("GatewayInvalidPayload")
    if parent is not None and not re.fullmatch(r"[A-Za-z0-9_.-]{1,120}", parent): raise CrawlError("GatewayInvalidPayload")
    key = "youtube:v_" + video
    return {"source": "youtube", "id": "youtube:c_" + cid if cid else key,
            "externalId": "c_" + cid if cid else "v_" + video, "postId": key,
            "kind": "Comment" if cid else "Post", "parentId": ("youtube:c_" + parent if parent else key) if cid else None,
            "body": clip(body,200000), "title": clip(title,1000), "author": clip(author,128),
            "score": number(score), "reportedComments": number(reported), "createdUtc": timestamp(published),
            "permalink": "https://www.youtube.com/watch?v=" + video + ("&lc=" + cid if cid else "")}

def discover(request, meter):
    # Import the concrete pinned class: ddgs.__init__ exports a proxy that discards subclasses.
    from ddgs.ddgs import DDGS
    query = request.get("query")
    if not isinstance(query, str) or not query.strip() or len(query) > 650 or request.get("sort", "relevance") != "relevance" or request.get("timeRange", "all") != "all":
        raise CrawlError("GatewayUnsupportedScope")
    limit=request.get("limit",10)
    if type(limit) is not int or not 1 <= limit <= 20: raise CrawlError("GatewayInvalidPayload")
    # Fixed engines and worker cap; never use the unbounded "all" backend or proxy rotation.
    class BoundedDDGS(DDGS):
        def __init__(self,*args,**kwargs):super().__init__(*args,**kwargs);self._proxy=None
        def _get_engines(self, category, backend):
            engines=super()._get_engines(category, backend)
            for engine in engines:
                client=engine.http_client
                if getattr(client,"_bt_metered",False): continue
                original=client.request
                def send(*args,_send=original,**kwargs):
                    meter.take(); result=_send(*args,**kwargs);meter.check(result.status_code);return result
                client.request=send;client._bt_metered=True
            return engines
    DDGS.threads=1
    with BoundedDDGS(timeout=8) as search:
        try:rows=search.text(f"{query.strip()} site:{DOMAINS[request['source']]}",max_results=min(20,max(limit,5)),backend="bing,brave,google",region="us-en")
        except Exception as error:
            if meter.terminal:raise meter.terminal
            if type(error).__name__=="DDGSException" and str(error)=="No results found.":rows=[]
            else:raise
    if meter.terminal: raise meter.terminal
    urls=[];hits=[];seen=set()
    for row in rows:
        url=row.get("href"); identifier=post_id(request["source"],url)
        if not identifier or identifier in seen: continue
        seen.add(identifier);urls.append(url);hits.append({"url":url,"rank":len(urls),"title":clip(row.get("title"),500),"snippet":clip(row.get("body"),1000)})
        if len(urls)>=limit:break
    return {**frame(request),"search":{"urls":urls,"hits":hits,"query":query.strip(),"ranking":"gateway-discovery","timeRange":"all","limitation":"GatewayDiscoveryOnly" if urls else None}}

class Metadata(HTMLParser):
    def __init__(self): super().__init__(); self.values={}
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if tag=="meta" and attrs.get("property") in ("og:title","og:description"): self.values[attrs["property"]]=attrs.get("content")

def youtube_comments(request, meter):
    from youtube_comment_downloader import YoutubeCommentDownloader, SORT_BY_RECENT
    video=request["postId"];sdk=YoutubeCommentDownloader();sdk.session.trust_env=False
    original=sdk.session.request;meta=Metadata();htmls=[]
    def bounded(method,url,**kwargs):
        parsed=urlsplit(url)
        if parsed.scheme!="https" or parsed.hostname not in {"www.youtube.com","youtube.com"} or parsed.port not in (None,443): raise CrawlError("SourceAccessDenied")
        meter.take();kwargs.update(timeout=(5,10),allow_redirects=False,stream=True)
        response=original(method,url,**kwargs);meter.check(response.status_code)
        if 300 <= response.status_code < 400: response.close();raise CrawlError("NEED_LOGIN")
        try:
            data=bytearray()
            for part in response.iter_content(65536):
                data.extend(part)
                if len(data)>4_000_000:raise CrawlError("GatewayPayloadTooLarge")
            response._content=bytes(data);response._content_consumed=True
        finally:response.close()
        if method.upper()=="GET": meta.feed(response.text);htmls.append(response.text)
        return response
    sdk.session.request=bounded
    rows=[];warning=None
    try:
        for item in sdk.get_comments(video,sort_by=SORT_BY_RECENT,language="en",sleep=0):
            cid=item.get("cid");parent=cid.split(".",1)[0] if item.get("reply") and isinstance(cid,str) and "." in cid else None
            if item.get("reply") and not parent:raise CrawlError("GatewayUnresolvedItems")
            rows.append(content(video,cid=cid,parent=parent,body=item.get("text"),author=item.get("author")))
            if len(rows)>=50:break
    except CrawlError as error:
        if error.code!="REQUEST_BUDGET" or not htmls:raise
        warning="GatewayRequestBudget"
    finally:sdk.session.close()
    if not htmls:raise CrawlError("UPSTREAM_BROKEN")
    details={}
    for html in htmls:
        match=re.search(r"(?:var\s+)?ytInitialPlayerResponse\s*=\s*",html)
        if match:
            try:details=json.JSONDecoder().raw_decode(html[match.end():])[0].get("videoDetails",{})
            except (ValueError,AttributeError):pass
    if details.get("videoId") not in (None,video):raise CrawlError("GatewayInvalidPayload")
    root=content(video,title=details.get("title") or meta.values.get("og:title"),body=details.get("shortDescription") or meta.values.get("og:description"),author=details.get("author"))
    return page(request,[root,*rows],warning or ("GatewaySampleLimit" if len(rows)>=50 else "GatewayCoverageUnverified"))

def yt_dlp(request, meter):
    import yt_dlp as package
    from yt_dlp.networking.exceptions import HTTPError
    class BoundedYDL(package.YoutubeDL):
        def urlopen(self, request):
            url=request if isinstance(request,str) else request.url
            parsed=urlsplit(url)
            if parsed.scheme!="https" or parsed.hostname not in {"www.youtube.com","youtube.com","youtubei.googleapis.com"} or parsed.port not in (None,443): raise CrawlError("SourceAccessDenied")
            meter.take()
            try:response=super().urlopen(request)
            except HTTPError as error:meter.check(error.status);raise
            meter.check(response.status);return response
    class Quiet:
        def debug(self,*args):pass
        def warning(self,*args):pass
        def error(self,*args):pass
    opts={"quiet":True,"logger":Quiet(),"skip_download":True,"noplaylist":True,"getcomments":True,
          "socket_timeout":8,"retries":0,"extractor_retries":0,"fragment_retries":0,"cachedir":False,
          "ignore_no_formats_error":True,"js_runtimes":{},"proxy":"",
          "extractor_args":{"youtube":{"max_comments":["20","20","0","0","1"],"comment_sort":["new"],"player_client":["web"],"player_skip":["configs","js"],"skip":["hls","dash"]}}}
    with BoundedYDL(opts) as sdk:
        data=sdk.extract_info("https://www.youtube.com/watch?v="+request["postId"],download=False)
    if meter.terminal and meter.terminal.code!="REQUEST_BUDGET":raise meter.terminal
    if not data or data.get("id")!=request["postId"]:raise CrawlError("GatewayInvalidPayload")
    root=content(request["postId"],title=data.get("title"),body=data.get("description"),author=data.get("uploader"),published=data.get("timestamp"),reported=data.get("comment_count"))
    rows=[];seen=set()
    for row in (data.get("comments") or [])[:50]:
        if row.get("id") in seen:continue
        seen.add(row.get("id"));parent=row.get("parent")
        rows.append(content(request["postId"],cid=row.get("id"),parent=None if parent in (None,"root") else parent,
                            body=row.get("text"),author=row.get("author"),score=row.get("like_count"),published=row.get("timestamp")))
    return page(request,[root,*rows],"GatewayRequestBudget" if meter.terminal else "GatewaySampleLimit" if len(rows)>=20 else "GatewayCoverageUnverified")

def page(request, rows, warning):
    return {**frame(request),"page":{"contents":rows,"nextCursor":None,"warning":warning}}

def execute(provider, request):
    interval=request.get("minIntervalSeconds",3)
    if not isinstance(interval,(int,float)) or isinstance(interval,bool) or not 2 <= interval <= 60:interval=3
    maximum=request.get("maxRequests",6)
    if type(maximum) is not int or not 1 <= maximum <= 6:return {**frame(request),"errorCode":"GatewayInvalidPayload"}
    meter=Meter(limit=maximum,interval=interval)
    try:
        if request.get("source") not in SOURCES:raise CrawlError("GatewayUnsupportedScope")
        if provider=="ddgs" and request.get("operation")=="search": result=discover(request,meter)
        elif provider in ("yt-dlp","youtube-comments") and request.get("operation")=="fetch" and request.get("source")=="youtube" and re.fullmatch(r"[A-Za-z0-9_-]{11}",str(request.get("postId",""))) and request.get("cursor") is None:
            result=(yt_dlp if provider=="yt-dlp" else youtube_comments)(request,meter)
        else:raise CrawlError("GatewayUnsupportedScope")
    except CrawlError as error:result={**frame(request),"errorCode":error.code,"retryAfterUtc":error.retry}
    except Exception as error:
        # Messages stay local: only classify known SDK access walls; never emit raw provider text.
        text=str(error).lower()
        code=meter.terminal.code if meter.terminal else "NEED_SETUP" if isinstance(error,ImportError) else "PLATFORM_BLOCKED" if any(x in text for x in ("captcha","confirm you're not a bot","confirm you’re not a bot")) else "NEED_LOGIN" if any(x in text for x in ("sign in","log in","login required")) else "TIMEOUT" if "timeout" in type(error).__name__.lower() else "UPSTREAM_BROKEN"
        result={**frame(request),"errorCode":code}
    return {**result,"usage":{"upstreamRequests":meter.used,"limit":meter.limit,"unit":"upstream-http-attempt","coverage":"metered-adapter-calls"}}

def main():
    parser=argparse.ArgumentParser();parser.add_argument("--provider",choices=list(MODULES),required=True);parser.add_argument("--probe",action="store_true");args=parser.parse_args()
    if args.probe:
        print(json.dumps({"provider":args.provider,"installed":importlib.util.find_spec(MODULES[args.provider]) is not None,"credentialRequired":False,"liveVerified":False}));return
    raw=sys.stdin.buffer.readline(16385);request={}
    try:
        if len(raw)>16384:raise ValueError()
        request=json.loads(raw)
        if not isinstance(request,dict):raise ValueError()
        result=execute(args.provider,request)
    except (ValueError,TypeError):result={**frame({}),"errorCode":"GatewayInvalidPayload"}
    output=json.dumps(result,ensure_ascii=True)
    if len(output)>1_500_000:output=json.dumps({**frame(request),"errorCode":"GatewayPayloadTooLarge"})
    print(output)

if __name__=="__main__":main()
