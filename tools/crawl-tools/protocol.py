"""Bounded, credential-free wire format shared by isolated crawl adapters."""
from __future__ import annotations

import base64
import datetime as dt
import json
import re
from urllib.parse import urlsplit

MAX_WIRE = 1_500_000
MAX_CURSOR = 60_000
SOURCES = {"facebook-gql": "facebook", "tiktok-api": "tiktok", "evil0ctal": "tiktok", "asyncpraw": "reddit"}


class CrawlError(Exception):
    def __init__(self, code, retry_after=None):
        self.code, self.retry_after = code, retry_after
        super().__init__(code)


def identifier(value, numeric=False):
    value = str(value or "")
    if not re.fullmatch(r"[1-9][0-9]{0,24}" if numeric else r"[A-Za-z0-9_-]{1,80}", value):
        raise CrawlError("GatewayInvalidPayload")
    return value


def validate_request(request, provider):
    if not isinstance(request, dict) or request.get("source") != SOURCES[provider]:
        raise CrawlError("GatewayUnsupportedScope")
    if request.get("operation") != "fetch":
        raise CrawlError("GatewayUnsupportedScope")
    identifier(request.get("postId"), request["source"] != "reddit")
    if request.get("cursor") is not None and (not isinstance(request["cursor"], str) or len(request["cursor"]) > MAX_CURSOR):
        raise CrawlError("CURSOR_INVALID")


def state_for(request, provider):
    cursor = request.get("cursor")
    if not cursor:
        return {"v": 1, "provider": provider, "source": request["source"], "post": request["postId"],
                "top": None, "done": False, "replies": []}
    try:
        state = json.loads(base64.b64decode(cursor, altchars=b"-_", validate=True))
        if (state["v"], state["provider"], state["source"], state["post"]) != (1, provider, request["source"], request["postId"]):
            raise ValueError()
        if not isinstance(state["done"], bool) or not isinstance(state["replies"], list) or len(state["replies"]) > 500:
            raise ValueError()
        if state.get("top") is not None and (not isinstance(state["top"], (str, int)) or len(str(state["top"])) > 8192):
            raise ValueError()
        for item in state["replies"]:
            identifier(item["id"], request["source"] != "reddit")
            if len(json.dumps(item)) > 12000:
                raise ValueError()
        return state
    except (ValueError, KeyError, TypeError):
        raise CrawlError("CURSOR_INVALID") from None


def encode_state(state):
    if state["done"] and not state["replies"]:
        return None
    value = base64.urlsafe_b64encode(json.dumps(state, separators=(",", ":")).encode()).decode()
    if len(value) > MAX_CURSOR:
        raise CrawlError("CURSOR_CAPACITY")
    return value


def timestamp(value):
    if value is None:
        return None
    try:
        if isinstance(value, str) and not value.replace(".", "", 1).isdigit():
            parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        else:
            parsed = dt.datetime.fromtimestamp(float(value), dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")
    except (ValueError, TypeError, OverflowError, OSError):
        raise CrawlError("GatewayInvalidPayload") from None


def number(value, signed=False):
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value < (-2147483648 if signed else 0) or value > 2147483647:
        raise CrawlError("GatewayInvalidPayload")
    return int(value)


def content(source, post, *, comment=None, parent=None, author=None, body=None, title=None,
            created=None, score=None, reported=None, url=None, community=None):
    prefix = "v_" if source == "tiktok" else "t3_"
    post_key = f"{source}:{prefix}{post}"
    external = prefix + post if comment is None else ("c_" if source == "tiktok" else "t1_") + identifier(comment, source != "reddit")
    result = {"id": f"{source}:{external}", "source": source, "externalId": external,
              "postId": post_key, "kind": "Post" if comment is None else "Comment", "availability": "Available",
              "parentId": None if comment is None else (f"{source}:{'c_' if source == 'tiktok' else 't1_'}{identifier(parent, source != 'reddit')}" if parent else post_key),
              "author": author, "body": body, "title": title, "createdUtc": timestamp(created),
              "score": number(score, signed=True), "reportedComments": number(reported), "community": community, "permalink": url}
    for key, maximum in (("body", 200000), ("title", 1000), ("author", 128), ("community", 128)):
        if result[key] is not None and (not isinstance(result[key], str) or len(result[key]) > maximum):
            raise CrawlError("GatewayInvalidPayload")
    return result


def canonical_url(source, post):
    return {"facebook": f"https://www.facebook.com/{post}", "tiktok": f"https://www.tiktok.com/@_/video/{post}",
            "reddit": f"https://www.reddit.com/comments/{post}/"}[source]


def response(request, contents, state, warning=None):
    cursor = encode_state(state)
    ids = [c["id"] for c in contents]
    if len(ids) != len(set(ids)) or len(ids) > 1000 or cursor and cursor == request.get("cursor"):
        raise CrawlError("GatewayInvalidPayload")
    return {"schemaVersion": 1, "source": request["source"], "operation": request["operation"],
            "page": {"contents": contents, "nextCursor": cursor, "warning": warning},
            "complete": cursor is None and warning is None}


def error_response(request, error):
    return {"schemaVersion": 1, "source": request.get("source", ""), "operation": request.get("operation", ""),
            "errorCode": error.code, "retryAfterUtc": error.retry_after, "complete": False}


def classify(error):
    if isinstance(error, CrawlError):
        return error
    # Only class names/status codes cross the trust boundary; exception messages may contain credentials.
    name = type(error).__name__
    status = getattr(getattr(error, "response", None), "status_code", None) or getattr(getattr(error, "response", None), "status", None) or getattr(error, "error_code", None)
    if status == 429 or name in {"TooManyRequests", "RedditRateLimitExceeded"}:
        until = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=5)).isoformat()
        return CrawlError("RATE_LIMITED", until)
    if status == 401 or name in {"SessionExpiredError", "InvalidToken", "OAuthException", "DtsgTokenStillInvalidError"}:
        return CrawlError("NEED_LOGIN")
    if status == 403 or any(c.__name__ in {"Forbidden", "FacebookAccessException"} for c in type(error).__mro__):
        return CrawlError("SourceAccessDenied")
    if name in {"CaptchaException", "UpstreamRiskControl"}:
        return CrawlError("PLATFORM_BLOCKED")
    if status == 404 or name in {"NotFound", "PostNotFoundError"}:
        return CrawlError("NOT_FOUND")
    if isinstance(error, (TimeoutError,)) or "Timeout" in name:
        return CrawlError("TIMEOUT")
    if isinstance(error, (ImportError, FileNotFoundError)):
        return CrawlError("NEED_SETUP")
    return CrawlError("UPSTREAM_BROKEN")
