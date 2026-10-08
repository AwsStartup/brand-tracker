import unittest
from evaluate import evaluate


class MetricsTests(unittest.TestCase):
    def test_partial_recall_graded_ranking_and_unknowns(self):
        report = evaluate([{"id":"q", "judgments":{"a":3,"b":1,"noise":0}}],
                          [{"id":"q", "ranked_ids":["a","unknown"]}], 2)
        self.assertEqual(report["recall"], .5)
        self.assertGreater(report["ndcg"], .9)
        self.assertLess(report["ndcg"], 1)
        self.assertEqual(report["returned_unjudged"], 1)

    def test_no_positive_judgments_are_not_perfect_recall(self):
        result = evaluate([{"id":"q", "judgments":{"a":0}}], [{"id":"q","ranked_ids":[]}])
        self.assertIsNone(result["recall"])
        self.assertTrue(result["cases"][0]["empty_evidence_case"])

    def test_missing_queries_and_duplicate_hits_cannot_inflate_scores(self):
        case = [{"id":"q","judgments":{"a":1}}]
        with self.assertRaises(ValueError):
            evaluate(case, [])
        with self.assertRaises(ValueError):
            evaluate(case, [{"id":"q","ranked_ids":["a","a"]}])
