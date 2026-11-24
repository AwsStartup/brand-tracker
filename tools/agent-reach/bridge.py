"""Bounded BrandTracker protocol adapter for Agent Reach 1.6.1 at the pinned commit.

No setup, login, browser-session import, or software update is performed here.
Public web search is discovery only; the YouTube read action returns metadata,
never fabricated comments or a claim of complete conversation coverage.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hmac
import json
import os
import re
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

MAX_INPUT = 16_384
SOURCES = {"facebook", "threads", "tiktok", "youtube", "reddit"}
HOSTS = {
    "facebook": {"facebook.com", "www.facebook.com", "m.facebook.com"},
    "threads": {"threads.com", "www.threads.com", "threads.net", "www.threads.net"},
    "tiktok": {"tiktok.com", "www.tiktok.com", "m.tiktok.com"},
    "youtube": {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"},
    "reddit": {"reddit.com", "www.reddit.com", "old.reddit.com", "redd.it"},
}


def post_id(source, value):
    """Filter discovery to individual posts on the declared platform."""
    if not isinstance(value, str) or len(value) > 2048:
        return None
    try:
        url = urlsplit(value)
        if url.scheme != "https" or url.hostname not in HOSTS[source] or url.username or url.password or url.port not in (None, 443):
            return None
    except (ValueError, KeyError):
        return None
    if source == "youtube":
        value = url.path.strip("/") if url.hostname == "youtu.be" else (parse_qs(url.query).get("v") or [None])[0]
        if not value:
            match = re.fullmatch(r"/(?:shorts|live|embed)/([A-Za-z0-9_-]{11})/?", url.path)
            value = match[1] if match else None
        return value if value and re.fullmatch(r"[A-Za-z0-9_-]{11}", value) else None
    if source == "facebook":
        match = re.fullmatch(r"/(?:[A-Za-z0-9_.-]+/posts/(?:[^/]+/)?|groups/[A-Za-z0-9_.-]+/(?:posts|permalink)/)?([1-9][0-9]{0,24})/?", url.path)
        if match:
            return match[1]
        values = parse_qs(url.query).get("story_fbid", []) if url.path in ("/story.php", "/permalink.php") else []
        return values[0] if len(values) == 1 and re.fullmatch(r"[1-9][0-9]{0,24}", values[0]) else None
    patterns = {
        "threads": r"/(?:@[A-Za-z0-9_.]+/post/|t/)([A-Za-z0-9_-]{5,11})/?",
        "tiktok": r"/(?:@[^/]+/video/|v/)([1-9][0-9]{0,19})(?:\.html)?/?",
        "reddit": r"/(?:r/[^/]+/)?comments/([a-z0-9]+)(?:/.*)?",
    }
    if source == "reddit" and url.hostname == "redd.it":
        return url.path.strip("/") if re.fullmatch(r"/[a-z0-9]+/?", url.path) else None
    match = re.fullmatch(patterns[source], url.path)
    return match[1] if match else None


def agent_call(args):
    """Invoke a preinstalled package without a shell; parent enforces the total deadline."""
    # Temporary files keep upstream output out of RAM until its size has been checked.
    import tempfile
    import signal
    state_dir = Path(os.environ.get("CRAWL_GATEWAY_STATE_DIR", Path(__file__).resolve().parents[2] / ".local" / "crawl-gateway-state"))
    state_dir.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ)
    # Upstream uses HOME as its documented per-process isolation boundary. Do not change the host profile.
    env.update(HOME=str(state_dir), USERPROFILE=str(state_dir), XDG_CONFIG_HOME=str(state_dir / "config"),
               APPDATA=str(state_dir / "config"), LOCALAPPDATA=str(state_dir / "local"), PYTHONIOENCODING="utf-8")
    with tempfile.TemporaryFile() as stdout, tempfile.TemporaryFile() as stderr:
        kwargs = {"creationflags": subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP} if sys.platform == "win32" else {"start_new_session": True}
        process = subprocess.Popen([sys.executable, "-m", "agent_reach.cli", *args], stdout=stdout, stderr=stderr, env=env, **kwargs)
        try:
            process.wait(timeout=30)
        except subprocess.TimeoutExpired:
            if sys.platform == "win32":
                subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW, timeout=5, check=False)
            else:
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            process.wait(timeout=5)
            return {"ok": False, "error": {"code": "TIMEOUT"}}
        if stdout.tell() > 2_000_000:
            return {"ok": False, "error": {"code": "GatewayInvalidPayload"}}
        stdout.seek(0)
        try:
            output = json.load(stdout)
        except (ValueError, UnicodeError):
            return {"ok": False, "error": {"code": "NEED_SETUP" if process.returncode else "GatewayInvalidPayload"}}
        return output if isinstance(output, dict) else {"ok": False, "error": {"code": "GatewayInvalidPayload"}}


def execute(request, call=agent_call):
    source, operation = request.get("source"), request.get("operation")
    result = {"schemaVersion": 1, "source": source, "operation": operation, "complete": False}

    def error(code):
        return {**result, "errorCode": code}

    if source not in SOURCES or operation not in {"search", "fetch"}:
        return error("GatewayUnsupportedScope")
    if operation == "search":
        query, limit = request.get("query"), request.get("limit", 10)
        if not isinstance(query, str) or not query.strip() or len(query) > 650 or type(limit) is not int or not 1 <= limit <= 20:
            return error("GatewayInvalidPayload")
        if request.get("sort", "relevance") != "relevance" or request.get("timeRange", "all") != "all":
            return error("GatewayUnsupportedScope")
        if source == "youtube":
            args = ["youtube", "search", "--limit", str(limit), "--backend", "yt-dlp", "--timeout", "25", "--", query]
        elif source in {"facebook", "reddit"}:
            args = [source, "search", "--limit", str(limit), "--backend", "public-web", "--timeout", "25", "--", query]
        else:
            domains = "threads.net OR site:threads.com" if source == "threads" else "tiktok.com"
            args = ["web", "search", "--limit", str(limit), "--backend", "exa", "--timeout", "25", "--", f"({query}) site:{domains}"]
        upstream = call(args)
        if upstream.get("ok") is not True:
            return error(upstream.get("error", {}).get("code", "UPSTREAM_BROKEN"))
        urls, hits, seen = [], [], set()
        for item in upstream.get("items", [])[:100]:
            if not isinstance(item, dict):
                continue
            url = item.get("url")
            identifier = post_id(source, url)
            if not identifier or identifier in seen:
                continue
            seen.add(identifier)
            urls.append(url)
            hits.append({"url": url, "rank": len(urls), "title": clip(item.get("title"), 500), "snippet": clip(item.get("text"), 1000)})
            if len(urls) == limit:
                break
        return {**result, "search": {"urls": urls, "hits": hits, "query": query,
                                    "ranking": "gateway-discovery", "timeRange": "all",
                                    "limitation": "GatewayDiscoveryOnly" if urls else None}}
    # Agent Reach's other read actions can collapse comments into page text. Do not ingest those as a post.
    identifier = request.get("postId")
    if source != "youtube" or not isinstance(identifier, str) or not re.fullmatch(r"[A-Za-z0-9_-]{11}", identifier) or request.get("cursor") is not None:
        return error("GatewayUnsupportedScope")
    url = "https://www.youtube.com/watch?v=" + identifier
    upstream = call(["youtube", "read", "--backend", "yt-dlp", "--timeout", "25", "--", url])
    if upstream.get("ok") is not True:
        return error(upstream.get("error", {}).get("code", "UPSTREAM_BROKEN"))
    items = upstream.get("items", [])
    item = items[0] if items else {}
    if not isinstance(item, dict) or post_id("youtube", item.get("url")) != identifier:
        return error("GatewayInvalidPayload")
    key = "youtube:v_" + identifier
    post = {"source": source, "id": key, "externalId": "v_" + identifier, "postId": key, "kind": "Post",
            "title": clip(item.get("title"), 1000), "body": clip(item.get("text"), 200000),
            "author": clip(item.get("author"), 128), "permalink": url, "createdUtc": iso_date(item.get("published_at"))}
    return {**result, "page": {"contents": [post], "nextCursor": None, "warning": "GatewayCommentsUnavailable"}}


def clip(value, size):
    return value[:size] if isinstance(value, str) and value else None


def iso_date(value):
    try:
        parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        parsed = parsed.replace(tzinfo=dt.timezone.utc) if parsed.tzinfo is None else parsed
        return parsed.astimezone(dt.timezone.utc).isoformat() if 1970 <= parsed.year <= 2100 else None
    except (ValueError, AttributeError, TypeError):
        return None


def serve(host, port):
    api_key = os.environ.get("CRAWL_GATEWAY_API_KEY", "")
    if len(api_key) < 32:
        raise SystemExit("CRAWL_GATEWAY_API_KEY must contain at least 32 characters")
    gate = threading.BoundedSemaphore(1)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass  # Never log queries, tokens, URLs or customer text.

        def reply(self, status, body):
            payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(payload)

        def do_GET(self):
            self.reply(200 if self.path == "/health/live" else 404, {"status": "live", "coverageVerified": False})

        def do_POST(self):
            self.connection.settimeout(5)
            if self.path != "/v1/execute":
                return self.reply(404, {})
            if not hmac.compare_digest(self.headers.get("X-Api-Key", ""), api_key):
                return self.reply(403, {})
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 1 <= length <= MAX_INPUT:
                    return self.reply(413, {})
                if not gate.acquire(blocking=False):
                    return self.reply(503, {})
                try:
                    request = json.loads(self.rfile.read(length))
                    if not isinstance(request, dict):
                        return self.reply(400, {})
                    response = execute(request)
                finally:
                    gate.release()
                self.reply(200, response)
            except (ValueError, TimeoutError):
                self.reply(400, {})

    ThreadingHTTPServer((host, port), Handler).serve_forever()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--serve", action="store_true")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8091)
    args = parser.parse_args()
    if args.serve:
        return serve(args.host, args.port)
    try:
        raw = sys.stdin.buffer.readline(MAX_INPUT + 1)
        request = json.loads(raw) if len(raw) <= MAX_INPUT else None
        if not isinstance(request, dict):
            raise ValueError()
        response = execute(request)
    except (ValueError, TypeError):
        response = {"schemaVersion": 1, "source": None, "operation": None, "errorCode": "GatewayInvalidPayload"}
    sys.stdout.write(json.dumps(response, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
