import os
import unittest
from unittest.mock import patch
import numpy as np
from fastapi.testclient import TestClient

os.environ.setdefault("PROBLEMRADAR_SEMANTIC_TOKEN", "test-private-token-" + "a" * 32)
os.environ.setdefault("PROBLEMRADAR_SEMANTIC_MODEL", "mock-only")
import server


class EncodeTests(unittest.TestCase):
    def test_private_bounded_encoding_and_prefixes(self):
        calls = []
        def encoder(texts):
            calls.append(texts)
            return np.array([[1., 0.] for _ in texts])
        with patch("server.E5Encoder", lambda _: encoder), TestClient(server.app) as client:
            headers = {"X-Semantic-Token": os.environ["PROBLEMRADAR_SEMANTIC_TOKEN"]}
            self.assertEqual(client.post("/encode", json={"texts":["q"]}).status_code, 401)
            result = client.post("/encode", json={"texts":["thiếu vốn"]}, headers=headers)
            self.assertEqual(result.status_code, 200)
            self.assertEqual(calls[-1], ["passage: thiếu vốn"])
            self.assertEqual(result.json()["model"], server.SPACE)
            client.post("/encode", json={"texts":["q"], "query":True}, headers=headers)
            self.assertEqual(calls[-1], ["query: q"])
            for payload in ({"texts":["q"]*17}, {"texts":["q","x"],"query":True}, {"texts":[""]}, {"texts":["x"*2401]}):
                self.assertEqual(client.post("/encode", json=payload, headers=headers).status_code, 400)
            server.gate.acquire()
            try:
                self.assertEqual(client.post("/encode", json={"texts":["q"]}, headers=headers).status_code, 503)
            finally:
                server.gate.release()
