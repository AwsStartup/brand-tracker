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
  "PersistentIndex": true,
  "Endpoint": "http://127.0.0.1:5191",
  "Token": "<generate at least 32 random characters>",
  "MaxDocuments": 256,
  "TimeoutSeconds": 45
}
```

Run `tools/local-semantic/start.ps1`, then start/restart the API normally. The script starts a hidden loopback worker and does not install a Windows autostart service. Restart it after reboot; if unavailable, the application reports degraded retrieval and uses its existing paths. The current workspace has been configured and the worker is running. Other environments remain disabled unless explicitly configured.

## Bounds, privacy and failure handling

- Exact source/community/date/post scope is applied in SQL before text enters the worker; excluded, deleted and expired contents are not candidates.
- Default production path: `PersistentIndex=true`. Migration `CorpusSemanticIndex` stores versioned chunk vectors in SQL. The API background worker visits 32 source records per batch, waits one second between full batches and 30 seconds between sweeps/failures. Unchanged records are not re-encoded. `Jobs:Enabled=false` also disables indexing.
- Query processing encodes one query and scans all eligible indexed contents in SQL pages of 128, retaining at most 120 candidates. No newest-256 cap applies to this path. This is a streaming exact scan, not an ANN index: query cost still grows with the corpus. Measure before promising large-scale latency.
- Long bodies are split into overlapping 700-character chunks with short post/parent context before each chunk. Original evidence remains unchanged. The model still has a 256-token input budget; chunks/context are a retrieval representation, not a guarantee that the model understands every detail. A future token-aware chunker/reranker requires evaluation.
- `PersistentIndex=false` retains the legacy newest-256 window (`MaxDocuments`, up to 2,000) for rollback. Disabling the index does not erase stored source data or vectors.
- Configured, eligible mention-vector retrieval now runs even when local candidates exist. Its existing budget hook limits it to the allowed query embedding request. This may use an external embedding request where the previous local shortcut skipped it; usage is recorded separately. RRF combines ranks; positive cosine scores are candidates, not confidence probabilities or proof of relevance.
- Every source and parent used by a local hit is rechecked after inference. Edits, deletion and expiry invalidate it. Post eligibility is refreshed before final candidate materialization so expired data cannot return through lexical/recency fallback.
- Private header token; literal loopback HTTP endpoint only; no redirects, proxies or browser CORS support. Worker accepts bounded JSON bodies, at most 2,000 documents and 120 hits; one rank operation at a time. Busy worker returns 503 and API falls back. User cancellation propagates; an already running CPU batch may finish before worker capacity is released.
- `/rank` keeps its bounded ten-minute RAM cache for the legacy mode. `/encode` accepts up to 16 texts or one query, with explicit Content-Length, and returns pinned-model vectors for durable SQL storage. The worker itself does not write source text/query/vector logs. Vectors are now persisted in the application database and belong in its backup/access policy.
- Deleted/expired source vectors are removed by the next background batch. Retrieval rejects unavailable sources, edited dependencies and out-of-scope content immediately, before cleanup. Missing/stale vectors produce `CorpusIndexPending` with indexed/available counts; they are never interpreted as proof there is no relevant evidence.
- The worker timeout remains 45 seconds. A busy worker can cause explicit fallback. Indexing uses local CPU, no generative or external embedding calls. Tenant-private data is not enabled by this change; the existing public catalog scope remains.

## Verification

```powershell
artifacts/semantic-venv/Scripts/python.exe -m unittest discover -s tools/local-semantic -p "test_*.py"
artifacts/semantic-venv/Scripts/python.exe tools/local-semantic/evaluate.py
node tests/local-semantic-ui.cjs
```

The six authored Vietnamese cases achieved 5/6 top-1 and 6/6 top-3. The cloud-cost case ranked a payment complaint above the expected cloud comment. These are smoke tests with obvious distractors, **not production accuracy**, and the fixtures were not modified to conceal that miss. No model training/calibration was performed.

Initial live warehouse smoke test with a 512-document window: 512/638 eligible contents, 10 candidate posts, 24 seeds including 8 with recognized teencode; no problem-mention embeddings and no external AI calls in this test. First retrieval ~39.3 seconds, repeat ~1.1 seconds including SQL. A later cold run under machine load exceeded the 45-second worker timeout, demonstrating that the initial timing is not an SLA. The fast-path default and current local configuration were reduced to 256 documents; the UI reports the actual window and fallback explicitly. Artifacts: `artifacts/local-semantic-smoke.json`, `artifacts/local-semantic-live-result.json` (latest successful live run).

Release verification: 388 .NET tests passed including SQL, 5 worker Python tests passed; browser coverage checks, existing discovery flow and single-thread synthesis checks passed. Existing 7 Vietnamese/training tests remain separate. A stale discovery UI mock was updated to include the comment-quality endpoint added earlier.

Follow-up operational check: after reducing the window to 256, the then-eligible warehouse had 352 contents (retention changes eligibility over time). Retrieval succeeded with 256/352 contents, 7 candidate posts and 17 seeds including 4 with recognized teencode. Cold total latency was 46.6 seconds including database work; repeat was 1.2 seconds. Reducing the window did **not** establish a fast cold-start SLA under the observed machine load. Incremental background indexing is still needed to avoid paying this latency on a user's first query. API readiness and the CPU worker health both passed after restart.
