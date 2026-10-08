"""Offline, human-labelled baseline. Never automatically deploy a model to production."""
import argparse
import hashlib
import json
import unicodedata
from collections import Counter
from pathlib import Path
from vietnamese import normalize_social, VERSION as VI_VERSION

import joblib
import numpy as np
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.frozen import FrozenEstimator
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, f1_score, log_loss
from sklearn.pipeline import make_pipeline

LABELS = {
    "value": {"informative", "context_only", "noise", "uncertain"},
    "sentiment": {"positive", "negative", "neutral", "mixed", "uncertain"},
    "toxicity": {"toxic", "non_toxic", "uncertain"},
}


def normalize(text):
    return " ".join(unicodedata.normalize("NFC", text).casefold().split())


def validate(rows, dimension):
    """Fail closed on label provenance, cross-thread/author/text leakage and missing classes."""
    if dimension not in LABELS:
        raise ValueError("Unsupported dimension; bot/person is not inferable from this corpus")
    seen_ids, groups, texts, authors = set(), {}, {}, {}
    partitions = {key: [] for key in ("train", "validation", "test")}
    for row in rows:
        if row.get("label_source") != "human":
            raise ValueError("Gold labels must be human reviewed, not rules/model output")
        if not row.get("id") or row["id"] in seen_ids:
            raise ValueError("Missing or duplicate id")
        seen_ids.add(row["id"])
        split, group = row.get("split"), row.get("thread_id")
        if split not in partitions or not group:
            raise ValueError("Explicit thread_id and train/validation/test split required")
        text = normalize(normalize_social(row.get("text", "")))
        if not text:
            raise ValueError("Empty comment")
        for mapping, key in ((groups, group), (texts, text), (authors, row.get("author_key"))):
            if not key:
                continue
            if key in mapping and mapping[key] != split:
                raise ValueError("Thread, author or duplicate text leaks across splits")
            mapping[key] = split
        label = row.get("labels", {}).get(dimension)
        if label not in LABELS[dimension]:
            raise ValueError("Missing or unsupported human label")
        partitions[split].append(row)
    classes = {r["labels"][dimension] for r in partitions["train"]}
    if len(classes) < 2:
        raise ValueError("At least two classes are required")
    for split, data in partitions.items():
        if {r["labels"][dimension] for r in data} != classes:
            raise ValueError(f"All classes must occur in {split}; revise the grouped split")
    return partitions


def input_text(row):
    # Preserve diacritics/emoji/negation. Context is explicit; it is not attributed to this author.
    raw = "\n".join(f"[{key}] {row.get(key, '')}" for key in ("question", "post", "parent", "text"))
    normalized = "\n".join(f"[vi_{key}] {normalize_social(row.get(key, ''))}" for key in ("question", "post", "parent", "text"))
    return raw + "\n" + normalized


def train(input_path, output_dir, dimension, threshold):
    if not 0.5 <= threshold <= 1:
        raise ValueError("Abstention threshold must be between 0.5 and 1")
    raw = Path(input_path).read_bytes()
    rows = [json.loads(line) for line in raw.decode("utf-8-sig").splitlines() if line.strip()]
    parts = validate(rows, dimension)
    x = {k: [input_text(r) for r in v] for k, v in parts.items()}
    y = {k: [r["labels"][dimension] for r in v] for k, v in parts.items()}
    baseline = make_pipeline(TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5),
                                           max_features=60000, sublinear_tf=True),
                             LogisticRegression(class_weight="balanced", max_iter=1000, random_state=17))
    baseline.fit(x["train"], y["train"])
    model = CalibratedClassifierCV(FrozenEstimator(baseline), method="sigmoid")
    model.fit(x["validation"], y["validation"])
    probabilities = model.predict_proba(x["test"])
    predictions = model.classes_[probabilities.argmax(axis=1)]
    confidence = probabilities.max(axis=1)
    accepted = confidence >= threshold
    correctness = predictions == np.array(y["test"])
    ece = 0.0
    for low in np.arange(0, 1, 0.1):
        mask = (confidence >= low) & (confidence < low + 0.1 if low < 0.9 else confidence <= 1)
        if mask.any():
            ece += float(mask.mean() * abs(correctness[mask].mean() - confidence[mask].mean()))
    report = {
        "dimension": dimension, "data_sha256": hashlib.sha256(raw).hexdigest(),
        "sklearn_version": sklearn.__version__, "method": "char-tfidf-logreg-sigmoid-v2-vi", "normalization_version": VI_VERSION,
        "split_counts": {k: len(v) for k, v in parts.items()},
        "class_counts": {k: dict(Counter(v)) for k, v in y.items()},
        "macro_f1": f1_score(y["test"], predictions, average="macro"),
        "log_loss": log_loss(y["test"], probabilities, labels=model.classes_),
        "ece_10_bins": ece, "coverage": float(accepted.mean()),
        "accepted_accuracy": float(correctness[accepted].mean()) if accepted.any() else None,
        "abstention_threshold": threshold,
        "per_class": classification_report(y["test"], predictions, output_dict=True, zero_division=0),
        "deployment_approved": False,
        "limitations": "Offline baseline. Human review, external holdout and selection-recall evaluation required; no bot/person labels.",
    }
    directory = Path(output_dir)
    directory.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": model, "dimension": dimension, "threshold": threshold,
                 "input_format": "raw+vi/question/post/parent/text-v2", "normalization_version": VI_VERSION}, directory / "model.joblib")
    (directory / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", help="Human-labelled JSONL with explicit grouped splits")
    parser.add_argument("output", help="Local model/report directory; do not commit private training artifacts")
    parser.add_argument("--dimension", choices=LABELS, default="value")
    parser.add_argument("--threshold", type=float, default=0.8)
    args = parser.parse_args()
    result = train(args.input, args.output, args.dimension, args.threshold)
    print(json.dumps({key: result[key] for key in ("dimension", "split_counts", "macro_f1", "coverage", "deployment_approved")}))
