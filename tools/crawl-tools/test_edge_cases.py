import json
import unittest
from protocol import CrawlError, content, state_for
from providers import reddit_page, tiktok_page


class EdgeCases(unittest.TestCase):
    def test_tiktok_challenge_without_comment_fields_is_terminal(self):
        request={"source":"tiktok","operation":"fetch","postId":"123"}
        for data in ({"captcha":True},{"status_code":10101},{"verify_event":"challenge"}):
            with self.assertRaises(CrawlError) as result:
                tiktok_page(request,"tiktok-api",state_for(request,"tiktok-api"),data,[])
            self.assertEqual("PLATFORM_BLOCKED",result.exception.code)

    def test_reddit_zero_count_continue_thread_retains_subtree(self):
        request={"source":"reddit","operation":"fetch","postId":"abc"}
        page=reddit_page(request,state_for(request,"asyncpraw"),[{"kind":"more","data":{"children":[],"count":0,"parent_id":"t1_parent"}}])
        state=state_for({**request,"cursor":page["page"]["nextCursor"]},"asyncpraw")
        self.assertEqual([{"kind":"subtree","id":"parent"}],state["replies"])

    def test_reddit_negative_score_is_preserved(self):
        row=content("reddit","abc",comment="child",body="feedback",score=-12)
        self.assertEqual(-12,row["score"])

    def test_reddit_cross_thread_parent_is_rejected(self):
        request={"source":"reddit","operation":"fetch","postId":"abc"}
        with self.assertRaises(CrawlError):
            reddit_page(request,state_for(request,"asyncpraw"),[{"kind":"t1","data":{"id":"child","link_id":"t3_abc","parent_id":"t3_other"}}])


if __name__ == "__main__": unittest.main()
