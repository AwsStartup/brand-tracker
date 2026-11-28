import importlib.util
import json
import pathlib
import tempfile
import unittest
from unittest.mock import AsyncMock


class InstalledSDKs(unittest.TestCase):
    @unittest.skipUnless(importlib.util.find_spec("facebook_gql_scraper"),"isolated Facebook SDK")
    def test_facebook_cookie_scope_excludes_static_cdn(self):
        import requests
        from providers import Facebook
        with tempfile.TemporaryDirectory() as directory:
            path=pathlib.Path(directory)/"cookies.json"
            path.write_text(json.dumps([{"name":"c_user","value":"synthetic","domain":".facebook.com"}]))
            adapter=Facebook({"cookiesFile":str(path)})
            cdn=adapter.ctx.session.prepare_request(requests.Request("GET","https://static.xx.fbcdn.net/a.js"))
            fb=adapter.ctx.session.prepare_request(requests.Request("GET","https://web.facebook.com/"))
            self.assertNotIn("Cookie",cdn.headers)
            self.assertIn("synthetic",fb.headers.get("Cookie",""))

    @unittest.skipUnless(importlib.util.find_spec("asyncpraw"),"isolated Reddit SDK")
    def test_asyncpraw_raw_request_contract(self):
        import asyncio
        import asyncpraw
        async def check():
            async with asyncpraw.Reddit(client_id="synthetic",client_secret="synthetic",user_agent="fixture",check_for_async=False) as client:
                raw=[{"data":{"children":[]}}, {"data":{"children":[]}}]
                mock=AsyncMock(return_value=raw)
                client._core.request=mock
                result=await client.request(method="GET",path="/comments/abc",params={"limit":50})
                self.assertEqual(raw,result)
                self.assertEqual("GET",mock.call_args.kwargs["method"])
        asyncio.run(check())

    @unittest.skipUnless(importlib.util.find_spec("TikTokApi"),"isolated TikTok SDK")
    def test_tiktok_session_and_request_controls_are_supported(self):
        import inspect
        from TikTokApi import TikTokApi
        session=inspect.signature(TikTokApi.create_sessions).parameters
        request=inspect.signature(TikTokApi.make_request).parameters
        self.assertIn("enable_session_recovery",session)
        self.assertIn("num_sessions",session)
        self.assertIn("retries",request)
        self.assertIn("exponential_backoff",request)


if __name__ == "__main__": unittest.main()
