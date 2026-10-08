"""Offline retrieval scoring. No model calls, credentials or source mutations."""
import argparse
import json
import math
from pathlib import Path


def evaluate(cases, runs, k=20):
    if type(k) is not int or k < 1:
        raise ValueError("k must be positive")
    expected = {c["id"] for c in cases}
    if len(expected) != len(cases) or len({r["id"] for r in runs}) != len(runs):
        raise ValueError("Duplicate query IDs")
    if {r["id"] for r in runs} != expected:
        raise ValueError("Every evaluation query needs a result, including empty results")
    results = {r["id"]: r for r in runs}
    rows = []
    for case in cases:
        judgments = case["judgments"]
        if not judgments or any(type(g) is not int or g not in (0, 1, 2, 3) for g in judgments.values()):
            raise ValueError("Use explicit relevance grades 0..3")
        run = results[case["id"]]
        ranked = run["ranked_ids"]
        if len(set(ranked)) != len(ranked):
            raise ValueError("Duplicate retrieved IDs inflate ranking metrics")
        top = ranked[:k]
        relevant = {i for i, grade in judgments.items() if grade > 0}
        def dcg(grades):
            return sum((2**g - 1) / math.log2(i + 2) for i, g in enumerate(grades))
        ideal = dcg(sorted(judgments.values(), reverse=True)[:k])
        rows.append({"id": case["id"], "slice": case.get("slice", "unspecified"),
                     "recall": len(relevant.intersection(top)) / len(relevant) if relevant else None,
                     "ndcg": dcg([judgments.get(i, 0) for i in top]) / ideal if ideal else None,
                     "unjudged": sum(i not in judgments for i in top), "returned": len(top),
                     "empty_evidence_case": not relevant, "latency_ms": run.get("latency_ms")})
    def mean(key):
        values = [r[key] for r in rows if r[key] is not None]
        return sum(values) / len(values) if values else None
    judged_kind = sorted({c.get("label_source", "unspecified") for c in cases})
    return {"k": k, "queries": len(rows), "label_sources": judged_kind, "recall": mean("recall"), "ndcg": mean("ndcg"),
            "returned_unjudged": sum(r["unjudged"] for r in rows), "cases": rows,
            "limitation": "Retrieval against supplied judgments only. Unjudged hits are scored as zero gain; no claim of population accuracy, answer correctness or human validation."}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cases", type=Path, required=True)
    parser.add_argument("--runs", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--k", type=int, default=20)
    args = parser.parse_args()
    report = evaluate(json.loads(args.cases.read_text(encoding="utf-8-sig")),
                      json.loads(args.runs.read_text(encoding="utf-8-sig")), args.k)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "cases"}, ensure_ascii=True))
