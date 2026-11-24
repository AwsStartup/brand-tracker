import asyncio
import importlib.util
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch


@unittest.skipUnless(importlib.util.find_spec("TikTokApi"),"isolated TikTok SDK")
class TikTokCookies(unittest.TestCase):
    def test_adapter_passes_scoped_cookies_and_disables_recovery(self):
        from providers import tiktok_sdk
        seen=[]
        class API:
            async def __aenter__(self): return self
            async def __aexit__(self,*args): pass
            async def create_sessions(self,**kwargs): seen.append(kwargs)
            async def make_request(self,**kwargs):
                self.assert_request(kwargs)
                if "item/detail" in kwargs["url"]:
                    return {"itemInfo":{"itemStruct":{"id":"123","desc":"brand feedback","stats":{"commentCount":0}}}}
                return {"comments":[],"has_more":False}
            def assert_request(self,kwargs):
                assert kwargs["retries"]==1
                assert kwargs["url"].startswith("https://www.tiktok.com/api/")
        with tempfile.TemporaryDirectory() as directory:
            path=pathlib.Path(directory)/"cookies.json"
            path.write_text(json.dumps({"cookies":[{"name":"sessionid","value":"synthetic","domain":".tiktok.com"}]}))
            with patch("TikTokApi.TikTokApi",API):
                result=asyncio.run(tiktok_sdk({"source":"tiktok","operation":"fetch","postId":"123"},{"msToken":"synthetic","cookiesFile":str(path)}))
        self.assertEqual("sessionid",seen[0]["cookies"][0]["name"])
        self.assertFalse(seen[0]["enable_session_recovery"])
        self.assertEqual(1,seen[0]["num_sessions"])
        self.assertTrue(result["complete"])


if __name__ == "__main__": unittest.main()
