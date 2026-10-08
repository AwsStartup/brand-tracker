"""Private loopback service. Start with the supplied PowerShell script, never bind publicly."""
import asyncio
import contextlib
import hmac
import os
import threading
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import JSONResponse
from engine import E5Encoder, RankEngine, SPACE

token = os.environ.get("PROBLEMRADAR_SEMANTIC_TOKEN", "")
if len(token) < 32:
    raise RuntimeError("A private semantic service token is required")
engine = None
gate = threading.Lock()


@asynccontextmanager
async def lifespan(app):
    global engine
    engine = RankEngine(E5Encoder(os.environ["PROBLEMRADAR_SEMANTIC_MODEL"]))
    engine.encoder(["query: kiểm tra tiếng Việt"])
    async def cleanup():
        while True:
            await asyncio.sleep(30)
            if gate.acquire(blocking=False):
                try:
                    engine.purge()
                finally:
                    gate.release()
    task = asyncio.create_task(cleanup())
    yield
    task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await task


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def guard(request: Request, call_next):
    if not hmac.compare_digest(request.headers.get("x-semantic-token", "").encode(), token.encode()):
        return JSONResponse({"error": "unauthorized"}, status_code=401)
    if request.method == "POST":
        try:
            size = int(request.headers.get("content-length", "-1"))
        except ValueError:
            size = -1
        if size < 0 or size > 16000000:
            return JSONResponse({"error": "body-size"}, status_code=413)
    return await call_next(request)


@app.get("/health")
def health():
    return {"ready": engine is not None, "model": SPACE, "device": "cpu"}


@app.post("/rank")
def rank(payload: dict):
    query, docs, limit = payload.get("query"), payload.get("documents"), payload.get("limit", 120)
    if not isinstance(query, str) or not query.strip() or len(query) > 2400 or not isinstance(docs, list) or not 1 <= len(docs) <= 2000 or type(limit) is not int or not 1 <= limit <= 120:
        raise HTTPException(400, "Invalid rank request")
    seen = set()
    for doc in docs:
        if not isinstance(doc, dict) or not isinstance(doc.get("id"), str) or not 1 <= len(doc["id"]) <= 180 or doc["id"] in seen or not isinstance(doc.get("text"), str) or len(doc["text"]) > 2400 or type(doc.get("expires")) is not int:
            raise HTTPException(400, "Invalid document")
        seen.add(doc["id"])
    if not gate.acquire(blocking=False):
        raise HTTPException(503, "Local semantic worker busy")
    try:
        return engine.rank(query, docs, limit)
    finally:
        gate.release()


@app.post("/encode")
def encode(payload: dict):
    texts, query = payload.get("texts"), payload.get("query", False)
    if type(query) is not bool or not isinstance(texts, list) or not 1 <= len(texts) <= 16 or (query and len(texts) != 1):
        raise HTTPException(400, "Invalid encoding request")
    if any(not isinstance(t, str) or not t.strip() or len(t) > 2400 for t in texts):
        raise HTTPException(400, "Invalid text")
    if not gate.acquire(blocking=False):
        raise HTTPException(503, "Local semantic worker busy")
    try:
        vectors = engine.encoder([("query: " if query else "passage: ") + t for t in texts])
        return {"model": SPACE, "vectors": vectors.tolist()}
    finally:
        gate.release()
