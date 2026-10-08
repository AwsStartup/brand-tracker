import os
import unittest
from unittest.mock import patch
import numpy as np
from fastapi.testclient import TestClient

os.environ.setdefault("PROBLEMRADAR_SEMANTIC_TOKEN", "test-private-token-" + "a" * 32)
os.environ.setdefault("PROBLEMRADAR_SEMANTIC_MODEL", "mock-only")
import server


class ServerTests(unittest.TestCase):
    def setUp(self):
        self.model = patch("server.E5Encoder", lambda _: lambda texts: np.array([[1., 0.] for _ in texts]))
        self.model.start()
        self.client = TestClient(server.app)
        self.client.__enter__()
        self.headers = {"X-Semantic-Token": os.environ["PROBLEMRADAR_SEMANTIC_TOKEN"]}
        self.payload = {"query": "câu hỏi", "documents": [{"id": "c", "text": "mình không dùng được", "expires": 9999999999}], "limit": 1}

    def tearDown(self):
        self.client.__exit__(None, None, None)
        self.model.stop()

    def test_private_worker_requires_token_and_returns_scores(self):
        self.assertEqual(self.client.post("/rank", json=self.payload).status_code, 401)
        response = self.client.post("/rank", json=self.payload, headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["hits"][0]["id"], "c")
        self.assertEqual(self.client.get("/docs", headers=self.headers).status_code, 404)

    def test_limits_duplicate_ids_and_busy_worker(self):
        bad = {**self.payload, "documents": self.payload["documents"] * 2}
        self.assertEqual(self.client.post("/rank", json=bad, headers=self.headers).status_code, 400)
        self.assertEqual(self.client.post("/rank", json={**self.payload, "limit": 121}, headers=self.headers).status_code, 400)
        server.gate.acquire()
        try:
            self.assertEqual(self.client.post("/rank", json=self.payload, headers=self.headers).status_code, 503)
        finally:
            server.gate.release()


if __name__ == "__main__":
    unittest.main()
