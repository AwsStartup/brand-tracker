import json
import subprocess
import sys
import os
import socket
import time
import urllib.request
import urllib.error
import unittest
from pathlib import Path

import bridge

URL = "https://www.youtube.com/watch?v=jNQXAC9IVRw"


class BridgeTests(unittest.TestCase):
    def test_empty_search_is_a_valid_empty_result(self):
        result = bridge.execute({"operation": "search", "source": "youtube", "query": "Brand"}, lambda _: {"ok": True, "items": []})
        self.assertEqual([], result["search"]["urls"])
        self.assertIsNone(result["search"]["limitation"])
        self.assertNotIn("errorCode", result)

    def test_search_filters_profiles_foreign_hosts_and_duplicate_posts(self):
        items = [{"url": url, "text": "phản hồi"} for url in [URL, URL, "https://youtube.com/@brand", "https://evil.example/watch?v=jNQXAC9IVRw"]]
        result = bridge.execute({"operation": "search", "source": "youtube", "query": "Thương hiệu", "limit": 10}, lambda _: {"ok": True, "items": items})
        self.assertEqual([URL], result["search"]["urls"])
        self.assertEqual("GatewayDiscoveryOnly", result["search"]["limitation"])
        self.assertFalse(result["complete"])

    def test_dash_query_is_a_literal_argument(self):
        calls = []
        bridge.execute({"operation": "search", "source": "youtube", "query": "--timeout 999; echo secret"},
                       lambda args: calls.append(args) or {"ok": True, "items": []})
        self.assertEqual(["--", "--timeout 999; echo secret"], calls[0][-2:])

    def test_public_routes_do_not_open_native_session(self):
        for source in ["facebook", "reddit"]:
            calls = []
            bridge.execute({"operation": "search", "source": source, "query": "Brand"}, lambda args: calls.append(args) or {"ok": True, "items": []})
            self.assertIn("public-web", calls[0])

    def test_web_search_is_scoped_for_threads_and_tiktok(self):
        for source in ["threads", "tiktok"]:
            calls = []
            bridge.execute({"operation": "search", "source": source, "query": "Brand"}, lambda args: calls.append(args) or {"ok": True, "items": []})
            self.assertIn("site:" + ("threads.net" if source == "threads" else "tiktok.com"), calls[0][-1])

    def test_youtube_metadata_never_becomes_fake_comments(self):
        result = bridge.execute({"operation": "fetch", "source": "youtube", "postId": "jNQXAC9IVRw"},
                                lambda _: {"ok": True, "items": [{"url": URL, "title": "Brand", "text": "Mô tả", "raw": {"token": "secret"}}]})
        page = result["page"]
        self.assertEqual("GatewayCommentsUnavailable", page["warning"])
        self.assertEqual(["Post"], [c["kind"] for c in page["contents"]])
        self.assertNotIn("secret", json.dumps(result))

    def test_foreign_video_is_rejected(self):
        result = bridge.execute({"operation": "fetch", "source": "youtube", "postId": "jNQXAC9IVRw"}, lambda _: {"ok": True, "items": [{"url": "https://youtu.be/abcdefghijk"}]})
        self.assertEqual("GatewayInvalidPayload", result["errorCode"])

    def test_comments_or_non_youtube_reads_are_not_fabricated(self):
        for source in ["facebook", "reddit", "threads", "tiktok"]:
            result = bridge.execute({"operation": "fetch", "source": source, "postId": "123"}, lambda _: self.fail("must not execute"))
            self.assertEqual("GatewayUnsupportedScope", result["errorCode"])

    def test_sort_and_time_filters_are_not_silently_ignored(self):
        for values in [{"sort": "new"}, {"timeRange": "week"}]:
            result = bridge.execute({"operation": "search", "source": "youtube", "query": "Brand", **values}, lambda _: self.fail("must not execute"))
            self.assertEqual("GatewayUnsupportedScope", result["errorCode"])

    def test_platform_errors_remain_machine_readable_without_messages(self):
        for code in ["RATE_LIMITED", "NEED_LOGIN", "PLATFORM_BLOCKED", "NOT_FOUND", "TIMEOUT"]:
            result = bridge.execute({"operation": "search", "source": "youtube", "query": "Brand"},
                                    lambda _: {"ok": False, "error": {"code": code, "message": "secret"}})
            self.assertEqual(code, result["errorCode"])
            self.assertNotIn("secret", json.dumps(result))

    def test_url_validation_rejects_credentials_custom_ports_and_lookalike_hosts(self):
        for url in ["https://youtube.com.evil.example/watch?v=jNQXAC9IVRw", "https://user:pass@youtube.com/watch?v=jNQXAC9IVRw", "http://youtube.com/watch?v=jNQXAC9IVRw", "https://youtube.com:123/watch?v=jNQXAC9IVRw"]:
            self.assertIsNone(bridge.post_id("youtube", url))

    def test_supported_post_url_shapes(self):
        urls = {"facebook": "https://www.facebook.com/brand/posts/123", "threads": "https://www.threads.com/@brand/post/ABCDE12", "tiktok": "https://www.tiktok.com/@brand/video/123", "reddit": "https://www.reddit.com/r/brand/comments/abc123/title/", "youtube": URL}
        for source, url in urls.items():
            self.assertIsNotNone(bridge.post_id(source, url))

    def test_missing_dates_and_invalid_limits_remain_missing_or_errors(self):
        self.assertIsNone(bridge.iso_date(None))
        self.assertIsNone(bridge.iso_date("not-a-date"))
        for limit in [0, 21, True, "3"]:
            result = bridge.execute({"operation": "search", "source": "youtube", "query": "Brand", "limit": limit}, lambda _: self.fail("must not execute"))
            self.assertEqual("GatewayInvalidPayload", result["errorCode"])

    def test_cli_malformed_and_oversize_input_returns_json(self):
        for raw in ["[]", "{bad", "x" * 20000]:
            completed = subprocess.run([sys.executable, str(Path(bridge.__file__))], input=raw, text=True, capture_output=True, timeout=5)
            self.assertEqual(0, completed.returncode)
            self.assertEqual("GatewayInvalidPayload", json.loads(completed.stdout)["errorCode"])

    def test_http_gateway_requires_key_and_reports_health_without_claiming_coverage(self):
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        env = {**os.environ, "CRAWL_GATEWAY_API_KEY": "test-key-" + "x" * 32}
        process = subprocess.Popen([sys.executable, str(Path(bridge.__file__)), "--serve", "--port", str(port)], env=env,
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base = f"http://127.0.0.1:{port}"
        try:
            for _ in range(50):
                try:
                    with urllib.request.urlopen(base + "/health/live", timeout=1) as response:
                        self.assertFalse(json.load(response)["coverageVerified"])
                    break
                except urllib.error.URLError:
                    time.sleep(0.1)
            else:
                self.fail("gateway did not start")
            request = urllib.request.Request(base + "/v1/execute", data=b'{}', method="POST")
            with self.assertRaises(urllib.error.HTTPError) as raised:
                urllib.request.urlopen(request, timeout=2)
            self.assertEqual(403, raised.exception.code)
            request.add_header("X-Api-Key", env["CRAWL_GATEWAY_API_KEY"])
            with urllib.request.urlopen(request, timeout=2) as response:
                self.assertEqual("GatewayUnsupportedScope", json.load(response)["errorCode"])
        finally:
            process.terminate()
            process.wait(timeout=5)


if __name__ == "__main__":
    unittest.main()
