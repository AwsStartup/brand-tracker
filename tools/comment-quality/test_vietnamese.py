import json
import unittest
from pathlib import Path
from vietnamese import normalize_social
from train import input_text, validate
from test_train import fixtures


class VietnameseTests(unittest.TestCase):
    def test_shared_normalization_contract(self):
        path = Path(__file__).resolve().parents[2] / "backend/tests/fixtures/vi-social-normalization.json"
        for row in json.loads(path.read_text(encoding="utf-8-sig")):
            with self.subTest(raw=row["raw"]):
                self.assertEqual(row["expected"], normalize_social(row["raw"]))
                self.assertEqual(row["expected"], normalize_social(row["expected"]))

    def test_teencode_leakage_between_splits_is_rejected(self):
        rows = fixtures()
        rows[0]["text"] = "mik ko dùng đc"
        rows[-1]["text"] = "mình không dùng được"
        with self.assertRaisesRegex(ValueError, "leaks"):
            validate(rows, "value")

    def test_training_preserves_original_and_parent_attribution(self):
        value = input_text({"text": "mik ko dùng đc 😢", "parent": "đã trả 5$"})
        self.assertIn("[text] mik ko dùng đc 😢", value)
        self.assertIn("[vi_text] mình không dùng được 😢", value)
        self.assertIn("[vi_parent] đã trả 5$", value)


if __name__ == "__main__":
    unittest.main()
