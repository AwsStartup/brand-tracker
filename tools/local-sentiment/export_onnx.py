"""Export and quantize (Dynamic INT8 ONNX) Vietnamese & English sentiment models for BrandTracker."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import shutil

REPOSITORIES = {
    "vi": ("5CD-AI/Vietnamese-Sentiment-visobert", "39c0fb69f8ebfb0e0ff67ebcc261dc892e952cc0"),
    "en": ("cardiffnlp/twitter-roberta-base-sentiment-latest", "3216a57f2a0d9c45a2e6c20157c20c49fb4bf9c7"),
}


def _canonical_role(raw_label: str, language: str, index: int) -> str:
    candidate = raw_label.strip().upper()
    if candidate in ("NEG", "NEGATIVE"):
        return "negative"
    if candidate in ("POS", "POSITIVE"):
        return "positive"
    if candidate in ("NEU", "NEUTRAL"):
        return "neutral"
    idx = int(candidate[6:]) if candidate.startswith("LABEL_") else index
    order = ("negative", "positive", "neutral") if language == "vi" else ("negative", "neutral", "positive")
    return order[idx]


def export_one(language: str, output_dir: Path, local_source: Path | None = None) -> dict:
    import torch
    from transformers import AutoConfig, AutoModelForSequenceClassification, AutoTokenizer
    from onnxruntime.quantization import QuantType, quantize_dynamic

    repo, _ = REPOSITORIES[language]
    temp_dir = output_dir.parent / f"_tmp_onnx_{language}"
    if temp_dir.exists():
        shutil.rmtree(temp_dir)
    temp_dir.mkdir(parents=True, exist_ok=True)

    try:
        if local_source is not None and (local_source / "config.json").is_file():
            src = str(local_source)
            local_only = True
        else:
            src = repo
            local_only = False

        tokenizer = AutoTokenizer.from_pretrained(src, local_files_only=local_only, use_fast=True, trust_remote_code=False)
        config = AutoConfig.from_pretrained(src, local_files_only=local_only, trust_remote_code=False)
        model = AutoModelForSequenceClassification.from_pretrained(src, local_files_only=local_only, trust_remote_code=False)
        model.eval()
        model.to("cpu")

        tokenizer.save_pretrained(str(temp_dir))
        config.save_pretrained(str(temp_dir))
        if not (temp_dir / "tokenizer.json").is_file():
            raise RuntimeError(f"Fast tokenizer.json missing for {language}")

        sample = tokenizer(
            ["Kiểm tra cảm xúc" if language == "vi" else "Testing sentiment"],
            return_tensors="pt",
            padding=True,
            truncation=True,
            max_length=32,
        )

        class LogitsModule(torch.nn.Module):
            def __init__(self, inner):
                super().__init__()
                self.inner = inner

            def forward(self, input_ids, attention_mask):
                return self.inner(input_ids=input_ids, attention_mask=attention_mask).logits

        fp32_path = temp_dir / "model.fp32.onnx"
        int8_path = temp_dir / "model.int8.onnx"
        wrapper = LogitsModule(model)
        wrapper.eval()

        with torch.no_grad():
            torch.onnx.export(
                wrapper,
                (sample["input_ids"], sample["attention_mask"]),
                str(fp32_path),
                input_names=["input_ids", "attention_mask"],
                output_names=["logits"],
                dynamic_axes={
                    "input_ids": {0: "batch_size", 1: "sequence_length"},
                    "attention_mask": {0: "batch_size", 1: "sequence_length"},
                    "logits": {0: "batch_size"},
                },
                opset_version=17,
                do_constant_folding=True,
                dynamo=False,
            )

        quantize_dynamic(str(fp32_path), str(int8_path), weight_type=QuantType.QInt8)
        fp32_path.unlink(missing_ok=True)
        for extra in temp_dir.glob("*.onnx.data"):
            extra.unlink(missing_ok=True)

        id2label = getattr(config, "id2label", {}) or {}
        meta = {
            "language": language,
            "repository": repo,
            "quantization": "dynamic-int8",
            "sizeBytes": int8_path.stat().st_size,
            "roleMap": {str(k): _canonical_role(str(v), language, int(k)) for k, v in id2label.items()},
            "exportedAtUtc": datetime.now(timezone.utc).isoformat(),
        }
        (temp_dir / "onnx_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

        if output_dir.exists():
            shutil.rmtree(output_dir)
        output_dir.parent.mkdir(parents=True, exist_ok=True)
        temp_dir.rename(output_dir)
        return meta
    finally:
        if temp_dir.exists():
            shutil.rmtree(temp_dir, ignore_errors=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, help="Optional local HF models root (vi/ and en/)")
    parser.add_argument("--output", type=Path, required=True, help="Target directory for quantized ONNX INT8 models")
    args = parser.parse_args()

    for lang in ("vi", "en"):
        local_src = (args.source_root / lang) if args.source_root else None
        meta = export_one(lang, args.output / lang, local_src)
        print(f"[OK] {lang}: {round(meta['sizeBytes'] / (1024 * 1024), 2)} MB -> {args.output / lang}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
