# Local semantic retrieval for Vietnamese conversations

This optional CPU worker creates embeddings directly from eligible posts/comments without first paying a generative model to extract problem mentions. It is a candidate retriever, not a classifier of truth, sentiment, bots or market demand.

## Research and model

- [Multilingual E5 technical report](https://arxiv.org/abs/2402.05672).
- [Author model card](https://huggingface.co/intfloat/multilingual-e5-small): MIT metadata; Vietnamese is among the supported languages. Pinned snapshot: `614241f622f53c4eeff9890bdc4f31cfecc418b3`. Preserve upstream attribution/license notices when redistributing weights.
- [Sentence Transformers retrieve/re-rank design](https://sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html): dense retrieval proposes candidates; a separate stage checks relevance. This implementation retains the existing LLM catalog selection and grounded synthesis. It does **not** add a cross-encoder reranker yet.

Implementation uses author-prescribed `query:` / `passage:` prefixes, attention-mask mean pooling and L2 normalization. The 256-token limit is our latency tradeoff (not the model's full maximum). No remote model code or pickle weights: load safetensors locally with `trust_remote_code=False`. Runtime does not contact Hugging Face after explicit setup.

## Setup (Windows)

Use Python 3.10+ and a CPU PyTorch installation. Tested in this workspace with PyTorch 2.2.2+cpu and Transformers 4.44.2. The project venv isolates the added Transformers version from the existing Python setup.

```powershell
python -m venv --system-site-packages artifacts/semantic-venv
artifacts/semantic-venv/Scripts/python.exe -m pip install -r tools/local-semantic/requirements.txt
artifacts/semantic-venv/Scripts/python.exe tools/local-semantic/download.py
```

Configure **only the local secret settings**, never commit the token:

```json
"LocalSemantic": {
  "Enabled": true,
  "Endpoint": "http://127.0.0.1:5191",
  "Token": "<generate at least 32 random characters>",
  "MaxDocuments": 512,
  "TimeoutSeconds": 45
}
```

Run `tools/local-semantic/start.ps1`, then start/restart the API normally. The script starts a hidden loopback worker and does not install a Windows autostart service. Restart it after reboot; if unavailable, the application reports degraded retrieval and uses its existing paths. The current workspace has been configured and the worker is running. Other environments remain disabled unless explicitly configured.

## Bounds, privacy and failure handling

- Exact source/community/date/post scope is applied in SQL before text enters the worker; excluded, deleted and expired contents are not candidates.
- Default: newest 512 contents, maximum configurable 2,000. This is a bounded semantic window, **not a persistent full-corpus semantic index**. A busy thread can occupy much of the window; older/other conversations outside it rely on lexical retrieval or the legacy vector fallback.
- Anchor text precedes distinct post/parent context. Text is normalized with the shared Vietnamese/teencode rules but original evidence is unchanged. Per document: up to 1,600 UTF-16 units of anchor plus 240 per context; model input then truncates at 256 tokens. A useful passage late in a long comment can be missed.
- Fresh local semantic hits bypass external query-embedding calls. If local retrieval fails/returns none, existing mention-vector retrieval is attempted where configured. Lexical ranking and recency fallback remain. RRF combines ranks; similarity scores are not confidence probabilities.
- Every source and parent used by a local hit is rechecked after inference. Edits, deletion and expiry invalidate it. Post eligibility is refreshed before final candidate materialization so expired data cannot return through lexical/recency fallback.
- Private header token; literal loopback HTTP endpoint only; no redirects, proxies or browser CORS support. Worker accepts bounded JSON bodies, at most 2,000 documents and 120 hits; one rank operation at a time. Busy worker returns 503 and API falls back. User cancellation propagates; an already running CPU batch may finish before worker capacity is released.
- Cache contains text hashes and vectors **in memory only**, maximum 10,000 entries, at most ten minutes and no longer than the source expiry used for the cache entry. Periodic cleanup runs every 30 seconds. No source text, user query or vectors are logged to disk; weights and aggregate test outputs are local artifacts. Source deletion does not immediately erase a still-cached vector, but it cannot be returned by API without a fresh eligible source and the vector expires automatically.
- The API timeout is 45 seconds by default. Cold inference can take tens of seconds; this worker is optional and not a production-scale indexing daemon. For growing corpora, implement incremental indexing with retention/invalidation and measure balanced recall before increasing the window indiscriminately.

## Verification

```powershell
artifacts/semantic-venv/Scripts/python.exe -m unittest discover -s tools/local-semantic -p "test_*.py"
artifacts/semantic-venv/Scripts/python.exe tools/local-semantic/evaluate.py
node tests/local-semantic-ui.cjs
```

The six authored Vietnamese cases achieved 5/6 top-1 and 6/6 top-3. The cloud-cost case ranked a payment complaint above the expected cloud comment. These are smoke tests with obvious distractors, **not production accuracy**, and the fixtures were not modified to conceal that miss. No model training/calibration was performed.

Live warehouse smoke test: 512/638 eligible contents, 10 candidate posts, 24 seeds including 8 with recognized teencode; no problem-mention embeddings and no external AI calls in this test. First retrieval ~39.3 seconds, repeat ~1.1 seconds including SQL. These measurements are one local run, not an SLA or concurrency benchmark. Artifacts: `artifacts/local-semantic-smoke.json`, `artifacts/local-semantic-live-result.json`.

Release verification: 388 .NET tests passed including SQL, 5 worker Python tests passed; browser coverage checks, existing discovery flow and single-thread synthesis checks passed. Existing 7 Vietnamese/training tests remain separate. A stale discovery UI mock was updated to include the comment-quality endpoint added earlier.
