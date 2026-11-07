# Offline comment-quality baseline

Run from the repository root:

```powershell
python -m unittest discover -s tools/comment-quality -p "test_*.py"
python tools/comment-quality/train.py path/to/human-reviewed.jsonl artifacts/comment-model --dimension value
```

Use the dependencies in `requirements.txt`. The input rows require `id`, `thread_id`, explicit `split` (`train`, `validation`, `test`), `text`, `label_source: "human"`, and `labels.value` (or the chosen dimension). Optional `question`, `post`, `parent`, and `author_key` preserve context and enable author leakage checks. All observed classes must appear in each partition.

The Vietnamese input view uses the shared `backend/src/TopProblem.Core/Language/vi-social-v1.json`. Original text, emoji and negation remain in input; a separate normalized view handles selected teencode. Training rejects canonical duplicates across partitions. Ship the preprocessing code and exact lexicon version with an artifact; do not use v1 models with v2 inputs. Artifacts remain offline and `deployment_approved=false` until human-reviewed evaluation warrants deployment.

See [Vietnamese implementation and research mapping](../../docs/research/vietnamese-comment-intelligence.vi.md). Synthetic unit-test cases are software checks, not real-world model benchmarks.
