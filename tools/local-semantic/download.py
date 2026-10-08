"""Explicit setup step. Serving subsequently runs with local_files_only=True."""
from pathlib import Path
from huggingface_hub import snapshot_download
from engine import MODEL, REVISION

destination = Path(__file__).resolve().parents[2] / "artifacts/models/multilingual-e5-small"
snapshot_download(MODEL, revision=REVISION, local_dir=destination,
                  allow_patterns=["config.json", "model.safetensors", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json", "sentencepiece.bpe.model"])
print("Pinned model snapshot ready:", REVISION)
