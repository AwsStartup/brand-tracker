import asyncio
import importlib.util
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from protocol import CrawlError, classify, content, encode_state, state_for, validate_request
from providers import EvilClient, Facebook, reddit_page, response, tiktok_page
from import_cookies import import_cookies, read_cookies


def request(source="tiktok", cursor=None):
    return {"operation":"fetch", "source":source, "postId":"12345" if source != "reddit" else "abc", "cursor":cursor}


class Contracts(unittest.TestCase):
    def test_cursor_is_bound_to_provider_post_and_source(self):
        r=request(); state=state_for(r,"tiktok-api"); state["top"]="20"
        cursor=encode_state(state)
        self.assertEqual(state,state_for(request(cursor=cursor),"tiktok-api"))
        for changed in ({**r,"cursor":cursor,"postId":"999"},{**r,"cursor":"bad"}):
            with self.assertRaises(CrawlError): state_for(changed,"tiktok-api")
        with self.assertRaises(CrawlError): state_for({**r,"cursor":cursor},"evil0ctal")

    def test_scope_and_identifiers_are_not_urls(self):
        for r in ({**request(),"postId":"https://localhost"},{**request(),"operation":"download"},{**request(),"source":"facebook"}):
            with self.assertRaises(CrawlError): validate_request(r,"tiktok-api")

    def test_tiktok_preserves_top_cursor_and_reply_tree(self):
        r=request(); state=state_for(r,"tiktok-api")
        page=tiktok_page(r,"tiktok-api",state,{"comments":[{"cid":"21","text":"top","reply_comment_total":2}],"has_more":True,"cursor":20},[])
        r=request(cursor=page["page"]["nextCursor"]); state=state_for(r,"tiktok-api")
        page=tiktok_page(r,"tiktok-api",state,{"comments":[{"cid":"22","text":"reply","reply_to_reply_id":"0"}],"has_more":False},[])
        self.assertEqual("tiktok:c_21",page["page"]["contents"][0]["parentId"])
        state=state_for(request(cursor=page["page"]["nextCursor"]),"tiktok-api")
        self.assertEqual("20",state["top"]); self.assertFalse(state["done"]); self.assertEqual([],state["replies"])

    def test_tiktok_missing_paging_and_repeated_cursor_fail_closed(self):
        for data in ({"comments":[]},{"comments":[],"has_more":True,"cursor":0},{"comments":[],"has_more":True,"cursor":20}):
            state=state_for(request(),"tiktok-api"); state["top"]="20"
            with self.assertRaises(CrawlError): tiktok_page(request(),"tiktok-api",state,data,[])

    def test_tiktok_cross_post_payload_is_rejected(self):
        with self.assertRaises(CrawlError):
            tiktok_page(request(),"tiktok-api",state_for(request(),"tiktok-api"),{"comments":[{"cid":"1","aweme_id":"999"}],"has_more":False},[])

    def test_reddit_more_and_subtree_are_preserved(self):
        r=request("reddit"); state=state_for(r,"asyncpraw")
        data=[{"kind":"t1","data":{"id":"a","link_id":"t3_abc","parent_id":"t3_abc","body":"top","replies":{"data":{"children":[{"kind":"t1","data":{"id":"b","link_id":"t3_abc","parent_id":"t1_a","body":"reply"}}]}}}},
              {"kind":"more","data":{"children":["c"]}},{"kind":"more","data":{"children":[],"count":2,"parent_id":"t1_b"}}]
        page=reddit_page(r,state,data)
        self.assertEqual("reddit:t1_a",page["page"]["contents"][1]["parentId"])
        state=state_for(request("reddit",page["page"]["nextCursor"]),"asyncpraw")
        self.assertEqual([{"id":"c","kind":"more"},{"id":"b","kind":"subtree"}],state["replies"])

    def test_reddit_unresolved_and_cross_thread_are_not_complete(self):
        r=request("reddit")
        with self.assertRaises(CrawlError): reddit_page(r,state_for(r,"asyncpraw"),[],{"id":"lost"})
        with self.assertRaises(CrawlError): reddit_page(r,state_for(r,"asyncpraw"),[{"kind":"t1","data":{"id":"a","link_id":"t3_other","parent_id":"t3_other"}}])

    def test_rate_limit_and_subclass_access_are_terminal(self):
        class FacebookAccessException(Exception): pass
        class RestrictedGroup(FacebookAccessException): pass
        self.assertEqual("SourceAccessDenied",classify(RestrictedGroup("secret-cookie")).code)
        e=Exception("secret"); e.response=SimpleNamespace(status_code=429)
        self.assertEqual("RATE_LIMITED",classify(e).code); self.assertIsNotNone(classify(e).retry_after)

    def test_cookie_import_filters_domain_and_extracts_token(self):
        with tempfile.TemporaryDirectory() as temp:
            root=pathlib.Path(temp); (root/"tools/crawl-tools").mkdir(parents=True)
            (root/"tools/crawl-tools/config.example.json").write_text(json.dumps({"tiktok-api":{},"facebook-gql":{}}))
            cookies=root/"input.json"; cookies.write_text(json.dumps({"cookies":[{"name":"msToken","value":"secret","domain":".tiktok.com"},{"name":"other","value":"unrelated","domain":"evil.com"}]}))
            result=import_cookies(cookies,"tiktok",root)
            self.assertNotIn("secret",json.dumps(result))
            cfg=json.loads((root/".secrets/crawl-tools.json").read_text()); self.assertEqual("secret",cfg["tiktok-api"]["msToken"])
            self.assertEqual(1,len(json.loads((root/".secrets/native-search/tiktok.json").read_text())["cookies"]))

    def test_worker_errors_are_json_and_never_print_secrets(self):
        for value in ([1,2], {**request(),"postId":"bad url","cookie":"secret-test"}):
            result=subprocess.run([sys.executable,str(pathlib.Path(__file__).with_name("worker.py")),"--provider","tiktok-api"],input=json.dumps(value),text=True,capture_output=True,timeout=8)
            wire=json.loads(result.stdout); self.assertIn("errorCode",wire); self.assertNotIn("secret-test",result.stdout+result.stderr)

    @unittest.skipUnless(importlib.util.find_spec("httpx"),"httpx optional")
    def test_evil_connector_uses_only_fixed_routes_and_bearer_auth(self):
        import httpx
        seen=[]
        def handle(r):
            seen.append(r)
            return httpx.Response(200,json={"data":{"items":[],"has_more":False,"cursor":None}})
        client=EvilClient({"baseUrl":"http://127.0.0.1:8000","apiKey":"secret"},httpx.MockTransport(handle))
        data=client.get("video/comments",aweme_id="12345")
        self.assertEqual(False,data["has_more"]); self.assertEqual("Bearer secret",seen[0].headers["authorization"])
        self.assertEqual("/api/v1/tiktok/video/comments",seen[0].url.path)
        self.assertNotIn("proxy",seen[0].url.params); self.assertNotIn("url",seen[0].url.params)
        with self.assertRaises(CrawlError): client.get("download",url="http://169.254.169.254")
        client.client.close()

    @unittest.skipUnless(importlib.util.find_spec("httpx"),"httpx optional")
    def test_evil_redirect_and_pending_job_are_not_success(self):
        import httpx
        for status in (302,202):
            client=EvilClient({"baseUrl":"http://127.0.0.1:8000","apiKey":"secret"},httpx.MockTransport(lambda r:httpx.Response(status,headers={"location":"https://other.invalid"})))
            with self.assertRaises(CrawlError): client.get("video",aweme_id="12345")
            client.client.close()

    @unittest.skipUnless(importlib.util.find_spec("facebook_gql_scraper"),"SDK installed in isolated venv")
    def test_pinned_facebook_iterator_contract(self):
        from facebook_gql_scraper.structures import PaginatedIterator
        calls=[]
        def load(cursor): calls.append(cursor); return {"items":[{"id":"1"}],"page":{"has_next_page":True,"end_cursor":"next"}}
        it=PaginatedIterator(load,lambda d:d,lambda d:(d["items"],d["page"]),lambda d:d,iterator_type="test")
        it._load_next_page()
        self.assertEqual([{"id":"1"}],it._raw_buffer)
        frozen=it.freeze()._replace(remaining_raw=[])
        other=PaginatedIterator(load,lambda d:d,lambda d:(d["items"],d["page"]),lambda d:d,iterator_type="test")
        other.thaw(frozen); other._load_next_page()
        self.assertEqual([None,"next"],calls)


if __name__ == "__main__": unittest.main()
