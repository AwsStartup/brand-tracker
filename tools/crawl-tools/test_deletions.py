import unittest
from protocol import state_for
from providers import reddit_page


class Deletions(unittest.TestCase):
    def test_deleted_and_removed_reddit_data_become_empty_tombstones(self):
        request={"source":"reddit","operation":"fetch","postId":"abc"}
        for marker,status in (("[deleted]","Deleted"),("[removed]","Removed")):
            page=reddit_page(request,state_for(request,"asyncpraw"),[{"kind":"t1","data":{"id":"child","link_id":"t3_abc","parent_id":"t3_abc","body":marker,"author":"sensitive","score":3}}])
            row=page["page"]["contents"][0]
            self.assertEqual(status,row["availability"])
            self.assertIsNone(row["body"]);self.assertIsNone(row["author"]);self.assertIsNone(row["score"])


if __name__ == "__main__": unittest.main()
