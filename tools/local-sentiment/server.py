"""Private loopback sentiment sidecar for BrandTracker. Never bind publicly without auth."""
from contextlib import asynccontextmanager
import hmac
import os
import threading

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

from engine import SPACE, SentimentEngine

token = os.environ.get("BRANDTRACKER_SENTIMENT_TOKEN", "")
if len(token) < 32:
    raise RuntimeError("A private sentiment service token (>= 32 chars) is required")

engine: SentimentEngine | None = None
gate = threading.Lock()


@asynccontextmanager
async def lifespan(app):
    global engine
    engine = SentimentEngine(os.environ["BRANDTRACKER_SENTIMENT_MODELS"])
    engine.warmup()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def guard(request: Request, call_next):
    if not hmac.compare_digest(
        request.headers.get("x-sentiment-token", "").encode("utf-8"),
        token.encode("utf-8"),
    ):
        return JSONResponse({"error": "unauthorized"}, status_code=401)
    if request.method == "POST":
        try:
            size = int(request.headers.get("content-length", "-1"))
        except ValueError:
            size = -1
        if size < 0 or size > 4_000_000:
            return JSONResponse({"error": "body-size"}, status_code=413)
    return await call_next(request)


@app.get("/health")
def health():
    return {"ready": engine is not None, "model": SPACE, "device": "cpu-onnx-int8"}


@app.post("/classify")
def classify(payload: dict):
    items = payload.get("items") if isinstance(payload, dict) else None
    if not isinstance(items, list) or not 1 <= len(items) <= 64:
        raise HTTPException(400, "Invalid classify batch size (1..64)")
    seen = set()
    for item in items:
        if (
            not isinstance(item, dict)
            or not isinstance(item.get("id"), str)
            or not 1 <= len(item["id"]) <= 180
            or item["id"] in seen
            or not isinstance(item.get("text"), str)
            or len(item["text"]) > 4000
        ):
            raise HTTPException(400, "Invalid item in classify batch")
        seen.add(item["id"])
    if not gate.acquire(blocking=False):
        raise HTTPException(503, "Local sentiment worker busy")
    try:
        return engine.classify(items)
    finally:
        gate.release()
