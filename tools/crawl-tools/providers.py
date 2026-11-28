"""Adapters for audited, pinned SDKs. No credentials or platform payloads in cursors."""
from __future__ import annotations

import asyncio
import importlib.util
import json
import os
import pathlib
import time
from urllib.parse import urlencode, urlsplit

from protocol import (CrawlError, SOURCES, canonical_url, content, identifier,
                      response, state_for)


def settings():
    path = os.environ.get("BT_CRAWL_CONFIG")
    data = {}
    if path:
        raw = pathlib.Path(path).read_bytes()
        if len(raw) > 128000:
            raise CrawlError("NEED_SETUP")
        data = json.loads(raw)
    return data


def readiness(provider):
    cfg = settings().get(provider, {})
    module = {"facebook-gql": "facebook_gql_scraper", "tiktok-api": "TikTokApi", "asyncpraw": "asyncpraw", "evil0ctal": "httpx"}[provider]
    installed = importlib.util.find_spec(module) is not None
    configured = {"facebook-gql": bool(cfg.get("cookiesFile") and pathlib.Path(cfg["cookiesFile"]).is_file()),
                  "tiktok-api": bool(cfg.get("msToken")),
                  "evil0ctal": bool(cfg.get("baseUrl") and cfg.get("apiKey")),
                  "asyncpraw": bool(cfg.get("accessApproved") and cfg.get("clientId") and cfg.get("clientSecret") and cfg.get("userAgent"))}[provider]
    browser = True
    if provider == "tiktok-api" and installed:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as pw:
            browser = pathlib.Path(pw.chromium.executable_path).is_file()
    return {"provider": provider, "source": SOURCES[provider], "installed": installed,
            "configured": configured, "browserInstalled": browser, "liveVerified": False,
            "operations": ["fetch"], "ready": installed and configured and browser}


class Facebook:
    def __init__(self, cfg):
        import facebook_gql_scraper as fgs
        from facebook_gql_scraper.structures import FrozenPaginatedIterator
        self.fgs, self.Frozen = fgs, FrozenPaginatedIterator
        cookie_path = cfg.get("cookiesFile")
        if not cookie_path or not pathlib.Path(cookie_path).is_file():
            raise CrawlError("NEED_SETUP")
        # Cache is separate from the native browser session; never enable SDK debug dumps.
        cache = cfg.get("stateFile") or str(pathlib.Path(cookie_path).with_suffix(".gql-state.json"))
        self.ctx = fgs.FacebookContext(cookies_file=cookie_path, state_file=cache, quiet=True, debug=False)
        # Upstream loads a name/value jar without domain scope. Restore scope before any request,
        # so doc-id JavaScript downloads from fbcdn never receive account cookies.
        rows = json.loads(pathlib.Path(cookie_path).read_text(encoding="utf-8-sig"))
        self.ctx.session.cookies.clear()
        self.ctx.session.trust_env = False
        for row in rows:
            domain = row.get("domain", ".facebook.com")
            if domain.lstrip(".") not in {"facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com"}:
                continue
            expires = row.get("expires")
            if expires and expires != -1 and expires <= time.time():
                continue
            self.ctx.session.cookies.set(row["name"], row["value"], domain=domain, path=row.get("path", "/"), secure=True)
        original = self.ctx.session.request
        self.requests = 0

        def limited(method, url, **kwargs):
            self.requests += 1
            if self.requests > 16:
                raise CrawlError("REQUEST_BUDGET")
            parsed = urlsplit(url)
            if parsed.scheme != "https" or parsed.username or parsed.password or parsed.port not in (None, 443) or parsed.hostname not in {"www.facebook.com", "web.facebook.com", "facebook.com", "static.xx.fbcdn.net"}:
                raise CrawlError("SourceAccessDenied")
            kwargs["timeout"] = (5, 12)
            kwargs["allow_redirects"] = False
            result = original(method, url, **kwargs)
            if 300 <= result.status_code < 400:
                raise CrawlError("NEED_LOGIN")
            result.raise_for_status()
            if len(result.content) > 4_000_000:
                raise CrawlError("GatewayPayloadTooLarge")
            return result

        self.ctx.session.request = limited

    def fetch(self, request):
        state = state_for(request, "facebook-gql")
        pid = request["postId"]
        post = self.fgs.Post.from_post_id(self.ctx, pid)
        if str(post._data.get("id")) != pid:
            raise CrawlError("GatewayInvalidPayload")
        # The source URL retains group context; canonical public URL is still stable.
        items = []
        if not request.get("cursor"):
            data = post._data
            items.append(content("facebook", pid, body=data.get("text"), title=data.get("title"),
                                 created=data.get("creation_time"), score=data.get("reaction_count"),
                                 reported=data.get("comments_count"), url=canonical_url("facebook", pid)))
        parent = state["replies"][0] if state["replies"] else None
        if parent:
            raw = {"id": parent["id"], "feedback_id": parent["feedback"],
                   "reply_expansion_token": parent.get("expansion"), "reply_count": parent["count"]}
            iterator = self.fgs.Comment(self.ctx, raw, post=post).get_replies()
            cursor = parent.get("cursor")
        else:
            iterator, cursor = post.get_comments(), state["top"]
        if cursor is not None:
            frozen = iterator.freeze()._replace(cursor=cursor, has_next_page=True, remaining_raw=[])
            iterator.thaw(frozen)
        # Exactly one SDK page. Pinning this private seam is intentional and contract-tested.
        iterator._load_next_page()
        if "has_next_page" not in iterator._page_info:
            raise CrawlError("UPSTREAM_BROKEN")
        children = [iterator._item_wrapper(raw) for raw in iterator._raw_buffer]
        for comment in children:
            data = comment._data
            actual_parent = (data.get("parent_comment") or {}).get("id") or (parent["id"] if parent else None)
            items.append(content("facebook", pid, comment=comment.id, parent=actual_parent,
                                 body=data.get("text"), author=(data.get("author") or {}).get("name"),
                                 created=data.get("creation_time"), score=data.get("reaction_count")))
            if not parent and data.get("reply_count", 0):
                if not data.get("feedback_id"):
                    raise CrawlError("UPSTREAM_BROKEN")
                state["replies"].append({"id": identifier(comment.id, True), "feedback": data["feedback_id"],
                                         "expansion": data.get("reply_expansion_token"), "count": data["reply_count"], "cursor": None})
        next_cursor = iterator.freeze().cursor if not iterator._exhausted else None
        if next_cursor is not None and next_cursor == cursor:
            raise CrawlError("UPSTREAM_BROKEN")
        if parent:
            if next_cursor is None:
                state["replies"].pop(0)
            else:
                parent["cursor"] = next_cursor
        else:
            state["top"], state["done"] = next_cursor, next_cursor is None
        # SDK exposes ranked comments, not a guarantee of every comment visible to every account.
        warning = "GatewayCoverageUnverified" if state["done"] and not state["replies"] else None
        return response(request, items, state, warning)


def tiktok_post(pid, data, normalized=False):
    if normalized:
        if str(data.get("content_id")) != pid or not isinstance(data.get("stats"), dict):
            raise CrawlError("GatewayInvalidPayload")
        return content("tiktok", pid, title=data.get("title"), body=data.get("description"),
                       author=(data.get("author") or {}).get("unique_id"), created=data.get("created_at"),
                       score=data["stats"].get("digg_count"), reported=data["stats"].get("comment_count"),
                       url=canonical_url("tiktok", pid))
    if str(data.get("id")) != pid or not isinstance(data.get("stats"), dict):
        raise CrawlError("GatewayInvalidPayload")
    return content("tiktok", pid, body=data.get("desc"), author=(data.get("author") or {}).get("uniqueId"),
                   created=data.get("createTime"), score=data["stats"].get("diggCount"), reported=data["stats"].get("commentCount"),
                   url=canonical_url("tiktok", pid))


def tiktok_page(request, provider, state, data, items, normalized=False):
    if not isinstance(data, dict):
        raise CrawlError("UPSTREAM_BROKEN")
    if data.get("status_code", 0) in (10000, 10101) or data.get("captcha") or data.get("verify_event"):
        raise CrawlError("PLATFORM_BLOCKED")
    parent = state["replies"][0] if state["replies"] else None
    comments = data.get("items" if normalized else "comments")
    more = data.get("has_more")
    if not isinstance(comments, list) or more not in (True, False, 0, 1) or "has_more" not in data:
        raise CrawlError("UPSTREAM_BROKEN")
    if data.get("status_code", 0) != 0:
        raise CrawlError("UPSTREAM_BROKEN")
    next_cursor = str(data.get("cursor")) if more else None
    current = parent.get("cursor") if parent else state["top"]
    if more and (data.get("cursor") in (None, "", 0, "0") or next_cursor == str(current)):
        raise CrawlError("UPSTREAM_BROKEN")
    new_replies = []
    for c in comments:
        cid = identifier(c.get("comment_id" if normalized else "cid"), True)
        if str(c.get("content_id" if normalized else "aweme_id", request["postId"])) != request["postId"]:
            raise CrawlError("GatewayInvalidPayload")
        actual_parent = c.get("parent_id" if normalized else "reply_to_reply_id")
        if actual_parent in (None, "", 0, "0"):
            actual_parent = parent["id"] if parent else None
        items.append(content("tiktok", request["postId"], comment=cid, parent=actual_parent,
                             body=c.get("text"), author=(c.get("author" if normalized else "user") or {}).get("unique_id"),
                             created=c.get("created_at" if normalized else "create_time"), score=c.get("digg_count")))
        count = c.get("reply_count" if normalized else "reply_comment_total")
        if not parent and isinstance(count, int) and count > 0:
            new_replies.append({"id": cid, "cursor": None})
    if parent:
        if next_cursor is None:
            state["replies"].pop(0)
        else:
            parent["cursor"] = next_cursor
    else:
        state["top"], state["done"] = next_cursor, next_cursor is None
    state["replies"].extend(new_replies)
    return response(request, items, state)


async def tiktok_sdk(request, cfg):
    from TikTokApi import TikTokApi
    from import_cookies import read_cookies
    token = cfg.get("msToken")
    if not token:
        raise CrawlError("NEED_SETUP")
    state = state_for(request, "tiktok-api")
    cookies = read_cookies(cfg["cookiesFile"], "tiktok") if cfg.get("cookiesFile") else None
    async with TikTokApi() as api:
        await api.create_sessions(ms_tokens=[token], num_sessions=1, sleep_after=1, headless=True,
                                  browser="chromium", timeout=15000, enable_session_recovery=False,
                                  allow_partial_sessions=False, cookies=cookies,
                                  suppress_resource_load_types=["image", "media", "font"])
        items = []
        if not request.get("cursor"):
            # SDK info uses the public video page; hard deadline still belongs to the parent process.
            raw = await api.make_request(url="https://www.tiktok.com/api/item/detail/", params={"itemId": request["postId"]}, retries=1, exponential_backoff=False)
            details = (raw or {}).get("itemInfo", {}).get("itemStruct", {})
            items.append(tiktok_post(request["postId"], details))
        parent = state["replies"][0] if state["replies"] else None
        params = {"aweme_id": request["postId"], "count": 20, "cursor": (parent or {}).get("cursor") if parent else state["top"]}
        params["cursor"] = params["cursor"] or 0
        if parent:
            params["item_id"], params["comment_id"] = params.pop("aweme_id"), parent["id"]
        path = "reply/" if parent else ""
        data = await api.make_request(url=f"https://www.tiktok.com/api/comment/list/{path}", params=params, retries=1, exponential_backoff=False)
        return tiktok_page(request, "tiktok-api", state, data or {}, items)


class EvilClient:
    """Fixed read-only v5 routes; never relay url, proxy, download or identity parameters."""
    def __init__(self, cfg, transport=None):
        import httpx
        base = cfg.get("baseUrl", "").rstrip("/")
        url = urlsplit(base)
        if (url.scheme not in ("https", "http") or not url.hostname or url.username or url.password or url.query or url.fragment
                or url.path not in ("", "/") or url.scheme == "http" and url.hostname not in ("localhost", "127.0.0.1", "::1")
                or not cfg.get("apiKey")):
            raise CrawlError("NEED_SETUP")
        self.client = httpx.Client(base_url=base, headers={"Authorization": "Bearer " + cfg["apiKey"]}, timeout=12,
                                   follow_redirects=False, trust_env=False, transport=transport)

    def get(self, suffix, **params):
        if suffix not in ("video", "video/comments", "video/comments/replies"):
            raise CrawlError("GatewayUnsupportedScope")
        with self.client.stream("GET", "/api/v1/tiktok/" + suffix,
                                params={**params, "wait": 10, "include_raw": "false"}) as result:
            if result.status_code == 202:
                raise CrawlError("GatewayUnavailable")
            if 300 <= result.status_code < 400:
                raise CrawlError("SourceAccessDenied")
            result.raise_for_status()
            raw = bytearray()
            for chunk in result.iter_bytes():
                raw.extend(chunk)
                if len(raw) > 1_500_000:
                    raise CrawlError("GatewayPayloadTooLarge")
        envelope = json.loads(raw)
        if not isinstance(envelope, dict) or not isinstance(envelope.get("data"), dict):
            raise CrawlError("UPSTREAM_BROKEN")
        return envelope["data"]

    def fetch(self, request):
        state, items = state_for(request, "evil0ctal"), []
        try:
            if not request.get("cursor"):
                items.append(tiktok_post(request["postId"], self.get("video", aweme_id=request["postId"]), True))
            parent = state["replies"][0] if state["replies"] else None
            params = {"aweme_id": request["postId"], "count": 20}
            cursor = parent.get("cursor") if parent else state["top"]
            if cursor is not None:
                params["cursor"] = cursor
            if parent:
                params["comment_id"] = parent["id"]
            data = self.get("video/comments/replies" if parent else "video/comments", **params)
            return tiktok_page(request, "evil0ctal", state, data, items, True)
        finally:
            self.client.close()


def reddit_page(request, state, payload, requested=None):
    items, pending = [], []
    def walk(children):
        for child in children:
            kind, data = child.get("kind"), child.get("data")
            if not isinstance(data, dict):
                raise CrawlError("UPSTREAM_BROKEN")
            if kind == "more":
                ids = data.get("children", [])
                if not isinstance(ids, list):
                    raise CrawlError("UPSTREAM_BROKEN")
                pending.extend({"id": identifier(i), "kind": "more"} for i in ids)
                if not ids and str(data.get("parent_id", "")).startswith("t1_"):
                    parent = data.get("parent_id", "")
                    if not parent.startswith("t1_"):
                        raise CrawlError("UPSTREAM_BROKEN")
                    pending.append({"id": identifier(parent[3:]), "kind": "subtree"})
            elif kind in ("t1", "t3"):
                cid = identifier(data.get("id"))
                if kind == "t3" and cid != request["postId"] or kind == "t1" and data.get("link_id") != "t3_" + request["postId"]:
                    raise CrawlError("GatewayInvalidPayload")
                parent = data.get("parent_id", "")
                if kind == "t1" and not parent.startswith(("t1_", "t3_")):
                    raise CrawlError("GatewayInvalidPayload")
                if parent.startswith("t3_") and parent != "t3_" + request["postId"]:
                    raise CrawlError("GatewayInvalidPayload")
                score = data.get("score")
                c = content("reddit", request["postId"], comment=cid if kind == "t1" else None,
                            parent=parent[3:] if parent.startswith("t1_") else None, author=data.get("author"),
                            body=data.get("body" if kind == "t1" else "selftext"), title=data.get("title") if kind == "t3" else None,
                            created=data.get("created_utc"), score=score if isinstance(score, int) else None,
                            reported=data.get("num_comments") if kind == "t3" else None,
                            url=canonical_url("reddit", request["postId"]) if kind == "t3" else None, community=data.get("subreddit"))
                marker = data.get("body" if kind == "t1" else "selftext")
                if marker in ("[deleted]", "[removed]") or data.get("removed_by_category"):
                    c["availability"] = "Deleted" if marker == "[deleted]" else "Removed"
                    for field in ("body", "title", "author", "score", "reportedComments"):
                        c[field] = None
                items.append(c)
                replies = data.get("replies")
                if isinstance(replies, dict):
                    walk(replies.get("data", {}).get("children", []))
            else:
                raise CrawlError("UPSTREAM_BROKEN")
    walk(payload)
    if requested and not any(c["externalId"] == "t1_" + requested["id"] for c in items):
        raise CrawlError("GatewayUnresolvedItems")
    state["replies"].extend(pending)
    state["replies"] = list({(p["kind"], p["id"]): p for p in state["replies"]}.values())
    state["done"] = True
    return response(request, list({c["id"]: c for c in items}.values()), state)


async def reddit_sdk(request, cfg):
    import asyncpraw
    if not cfg.get("accessApproved") or not all(cfg.get(k) for k in ("clientId", "clientSecret", "userAgent")):
        raise CrawlError("NEED_SETUP")
    state = state_for(request, "asyncpraw")
    options = {"client_id": cfg["clientId"], "client_secret": cfg["clientSecret"], "user_agent": cfg["userAgent"],
               "ratelimit_seconds": 0, "timeout": 12, "check_for_async": False, "check_for_updates": False}
    if cfg.get("refreshToken"):
        options["refresh_token"] = cfg["refreshToken"]
    async with asyncpraw.Reddit(**options) as reddit:
        # Raw documented request interface preserves MoreComments and unexpanded reply frontiers.
        if not request.get("cursor"):
            data = await reddit.request(method="GET", path=f"/comments/{request['postId']}", params={"limit": 50, "sort": "old", "raw_json": 1})
            return reddit_page(request, state, data[0]["data"]["children"] + data[1]["data"]["children"])
        if not state["replies"]:
            raise CrawlError("CURSOR_INVALID")
        item = state["replies"].pop(0)
        if item["kind"] == "subtree":
            data = await reddit.request(method="GET", path=f"/comments/{request['postId']}", params={"comment": identifier(item["id"]), "limit": 50, "sort": "old", "raw_json": 1})
            children = data[1]["data"]["children"]
        else:
            data = await reddit.request(method="GET", path="/api/morechildren", params={"children": identifier(item["id"]), "link_id": "t3_" + request["postId"], "api_type": "json", "raw_json": 1})
            if data["json"].get("errors"):
                raise CrawlError("UPSTREAM_BROKEN")
            children = data["json"]["data"]["things"]
        return reddit_page(request, state, children, item)


async def fetch(provider, request):
    cfg = settings().get(provider, {})
    if provider == "facebook-gql":
        return await asyncio.to_thread(lambda: Facebook(cfg).fetch(request))
    if provider == "evil0ctal":
        return await asyncio.to_thread(lambda: EvilClient(cfg).fetch(request))
    if provider == "tiktok-api":
        return await tiktok_sdk(request, cfg)
    return await reddit_sdk(request, cfg)
