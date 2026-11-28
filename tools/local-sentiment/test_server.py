import importlib
import os
import sys
from pathlib import Path
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent))
from engine import SPACE


class DummyEngine:
    def warmup(self):
        pass

    def classify(self, items):
        return {
            "model": SPACE,
            "results": [
                {
                    "id": item["id"],
                    "language": "vi",
                    "sentiment": "Negative",
                    "binaryPolarity": "Negative",
                    "isPolarized": True,
                    "negativeScore": 0.88,
                    "positiveScore": 0.06,
                    "neutralScore": 0.06,
                    "maxNegativeScore": 0.88,
                    "maxPositiveScore": 0.06,
                    "confidence": 0.88,
                    "polarityConfidence": 0.9362,
                    "clauseMixed": False,
                    "needsReview": False,
                }
                for item in items
            ],
        }


class ServerTests(unittest.TestCase):
    def setUp(self):
        self.token = "t" * 36
        os.environ["BRANDTRACKER_SENTIMENT_TOKEN"] = self.token
        os.environ["BRANDTRACKER_SENTIMENT_MODELS"] = "."
        import server

        importlib.reload(server)
        self.server = server

    def test_auth_health_and_classify_contracts(self):
        with patch.object(self.server, "SentimentEngine", return_value=DummyEngine()):
            with TestClient(self.server.app) as client:
                self.assertEqual(client.get("/health").status_code, 401)
                headers = {"X-Sentiment-Token": self.token}
                health = client.get("/health", headers=headers)
                self.assertEqual(health.status_code, 200)
                self.assertEqual(health.json()["ready"], True)
                self.assertEqual(health.json()["model"], SPACE)

                bad = client.post("/classify", json={"items": []}, headers=headers)
                self.assertEqual(bad.status_code, 400)

                ok = client.post(
                    "/classify",
                    json={"items": [{"id": "c1", "text": "Mạng chậm quá"}]},
                    headers=headers,
                )
                self.assertEqual(ok.status_code, 200)
                self.assertEqual(ok.json()["results"][0]["sentiment"], "Negative")


if __name__ == "__main__":
    unittest.main()
