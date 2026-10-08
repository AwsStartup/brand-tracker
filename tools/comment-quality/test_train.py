import json
import tempfile
import unittest
from pathlib import Path
from train import train, validate


def fixtures():
    # Software smoke fixtures ONLY, not a quality benchmark.
    return [{"id": f"{split}-{i}", "thread_id": f"{split}-thread-{i}", "split": split,
             "text": f"{split} Ví dụ mô phỏng {i}: " + ("Tôi mất tiền vì lỗi thanh toán" if i % 2 else "haha vui quá"),
             "label_source": "human", "labels": {"value": "informative" if i % 2 else "noise"}}
            for split in ("train", "validation", "test") for i in range(12)]


class TrainingTests(unittest.TestCase):
    def test_thread_leakage(self):
        rows = fixtures()
        rows[-1]["thread_id"] = rows[0]["thread_id"]
        with self.assertRaises(ValueError):
            validate(rows, "value")

    def test_duplicate_leakage(self):
        rows = fixtures()
        rows[-1]["text"] = rows[0]["text"].upper()
        with self.assertRaises(ValueError):
            validate(rows, "value")

    def test_pseudo_labels_are_not_gold(self):
        rows = fixtures()
        rows[0]["label_source"] = "model"
        with self.assertRaises(ValueError):
            validate(rows, "value")

    def test_train_calibrate_and_report_offline_only(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "smoke.jsonl"
            source.write_text("\n".join(json.dumps(row, ensure_ascii=False) for row in fixtures()), encoding="utf-8")
            report = train(source, Path(directory) / "model", "value", 0.8)
            self.assertFalse(report["deployment_approved"])
            self.assertEqual(report["split_counts"]["test"], 12)
            self.assertTrue((Path(directory) / "model" / "model.joblib").exists())


if __name__ == "__main__":
    unittest.main()
