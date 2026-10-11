import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from quality import evaluate_quality


def inputs():
    cases = [{"id": "q", "question": "Vì sao shop thiếu tiền?", "slice": "startup-vi-teencode",
              "label_source": "synthetic", "split": "test", "group_ids": ["thread1"],
              "answerable": True, "required_aspects": ["cashflow", "counterpoint"],
              "judgments": {"a": 3, "b": 2, "noise": 0}}]
    runs = [{"id": "q", "ranked_ids": ["a", "noise"], "latency_ms": 12,
             "answer": {"abstained": False, "claims": [
                 {"id": "c", "kind": "evidence", "citation_ids": ["a"]},
                 {"id": "h", "kind": "hypothesis", "citation_ids": []}]},
             "review": {"source": "synthetic", "claims": [{"id": "c", "supported": True}],
                        "covered_aspects": ["cashflow"]}}]
    return cases, runs


class QualityTests(unittest.TestCase):
    def test_failed_run_remains_in_retrieval_and_is_not_correct_abstention(self):
        cases, runs = inputs()
        cases[0].update(answerable=False, required_aspects=[], judgments={'a':0})
        runs[0].update(execution_status='failed', ranked_ids=[], answer=None, review=None)
        report = evaluate_quality(cases, runs)
        self.assertEqual(report['retrieval']['queries'], 1)
        self.assertEqual(report['answers']['failed_queries'], 1)
        self.assertEqual(report['answers']['completion_rate'], 0)
        self.assertIsNone(report['answers']['unsafe_answer_rate'])
        self.assertIsNone(report['cases'][0]['abstained'])

    def test_failed_run_cannot_claim_an_answer_or_review(self):
        cases, runs = inputs()
        runs[0]['execution_status'] = 'failed'
        with self.assertRaises(ValueError):
            evaluate_quality(cases, runs)

    def test_separates_retrieval_support_coverage_and_hypotheses(self):
        cases, runs = inputs()
        result = evaluate_quality(cases, runs, 2)
        self.assertEqual(result['retrieval']['recall'], .5)
        self.assertEqual(result['answers']['claim_support_rate'], 1)
        self.assertEqual(result['answers']['mean_aspect_coverage'], .5)
        self.assertEqual(result['answers']['hypotheses'], 1)
        self.assertIsNone(result['answers']['unsafe_answer_rate'])
        self.assertEqual(result['slices']['startup-vi-teencode']['answers']['queries'], 1)

    def test_missing_review_is_unknown_not_perfect(self):
        cases, runs = inputs()
        runs[0].pop('review')
        a = evaluate_quality(cases, runs)['answers']
        self.assertIsNone(a['claim_support_rate'])
        self.assertEqual(a['claim_review_coverage'], 0)
        self.assertIsNone(a['mean_aspect_coverage'])

    def test_null_support_and_missing_aspects_remain_unknown(self):
        cases, runs = inputs()
        runs[0]['review']['claims'][0]['supported'] = None
        runs[0]['review'].pop('covered_aspects')
        a = evaluate_quality(cases, runs)['answers']
        self.assertIsNone(a['claim_support_rate'])
        self.assertIsNone(a['mean_aspect_coverage'])

    def test_micro_support_counts_each_claim_and_keeps_review_coverage(self):
        cases, runs = inputs()
        runs[0]['answer']['claims'] += [{"id":"bad","kind":"inference","citation_ids":[]},
                                      {"id":"unknown","kind":"evidence","citation_ids":["outside"]}]
        runs[0]['review']['claims'].append({"id":"bad","supported":False})
        a = evaluate_quality(cases, runs)['answers']
        self.assertEqual(a['claim_support_rate'], .5)
        self.assertEqual(a['claim_review_coverage'], 2 / 3)
        self.assertEqual(a['citation_coverage'], 2 / 3)
        self.assertEqual(a['citation_ids_outside_retrieval'], 1)
        self.assertEqual(a['unjudged_citation_ids'], 1)

    def test_false_abstention_and_no_evidence_are_different_denominators(self):
        cases, runs = inputs()
        cases.append({**copy.deepcopy(cases[0]), 'id':'empty','answerable':False,
                      'required_aspects':[], 'group_ids':['thread2'], 'judgments':{'z':0}})
        runs[0]['answer'] = {'abstained':True, 'claims':[]}
        runs[0]['review'] = {'source':'synthetic','claims':[], 'covered_aspects':[]}
        runs.append({'id':'empty','ranked_ids':['z'], 'answer':{'abstained':False,
                     'claims':[{'id':'invented','kind':'inference','citation_ids':['z']}]},
                     'review':{'source':'synthetic','claims':[{'id':'invented','supported':False}]}})
        a = evaluate_quality(cases, runs)['answers']
        self.assertEqual(a['false_abstention_rate'], 1)
        self.assertEqual(a['unsafe_answer_rate'], 1)
        self.assertEqual(a['mean_aspect_coverage'], 0)

    def test_correct_abstention_not_perfect_claim_support(self):
        cases, runs = inputs()
        cases[0].update(answerable=False, required_aspects=[], judgments={'a':0})
        runs[0].update(answer={'abstained':True, 'claims':[]}, review=None)
        a = evaluate_quality(cases, runs)['answers']
        self.assertEqual(a['unsafe_answer_rate'], 0)
        self.assertIsNone(a['claim_support_rate'])
        self.assertIsNone(a['mean_aspect_coverage'])

    def test_leakage_checked_even_in_unselected_partition(self):
        for shared in ('group', 'evidence'):
            cases, runs = inputs()
            other = copy.deepcopy(cases[0])
            other.update(id='dev', split='development')
            if shared == 'group': other['judgments'] = {'new':1}
            else: other['group_ids'] = ['different-alias']
            with self.subTest(shared=shared), self.assertRaisesRegex(ValueError, 'leaks'):
                evaluate_quality(cases + [other], runs)

    def test_split_selects_exact_runs_and_does_not_mutate_input(self):
        cases, runs = inputs()
        other = copy.deepcopy(cases[0])
        other.update(id='dev', split='development', group_ids=['new'], judgments={'new':1})
        before = copy.deepcopy((cases, runs))
        self.assertEqual(evaluate_quality(cases+[other], runs)['answers']['queries'], 1)
        self.assertEqual((cases, runs), before)

    def test_missing_extra_duplicate_runs_rejected(self):
        cases, runs = inputs()
        for invalid in ([], runs + runs, runs + [{**runs[0], 'id':'extra'}]):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                evaluate_quality(cases, invalid)

    def test_supported_claim_cannot_have_missing_unretrieved_or_irrelevant_citation(self):
        for citations in ([], ['b'], ['noise'], ['invented']):
            cases, runs = inputs()
            runs[0]['answer']['claims'][0]['citation_ids'] = citations
            with self.subTest(citations=citations), self.assertRaisesRegex(ValueError, 'Supported claims'):
                evaluate_quality(cases, runs)

    def test_duplicate_ranked_claim_review_and_citation_ids_rejected(self):
        for target in ('ranked_ids', 'claims', 'review', 'citations'):
            cases, runs = inputs()
            if target == 'ranked_ids': runs[0]['ranked_ids'] *= 2
            if target == 'claims': runs[0]['answer']['claims'] *= 2
            if target == 'review': runs[0]['review']['claims'] *= 2
            if target == 'citations': runs[0]['answer']['claims'][0]['citation_ids'] *= 2
            with self.subTest(target=target), self.assertRaises(ValueError):
                evaluate_quality(cases, runs)

    def test_invalid_review_cannot_silently_improve_score(self):
        for update in ({'claims':[{'id':'unknown','supported':True}]},
                       {'claims':[{'id':'h','supported':True}]},
                       {'claims':[{'id':'c','supported':1}]},
                       {'covered_aspects':['invented']}, {'source':''}):
            cases, runs = inputs()
            runs[0]['review'].update(update)
            with self.subTest(update=update), self.assertRaises(ValueError):
                evaluate_quality(cases, runs)

    def test_invalid_abstention_and_empty_answer_rejected(self):
        for answer in ({'abstained':True,'claims':[{'id':'x'}]}, {'abstained':False,'claims':[]},
                       {'abstained':1,'claims':[]}, {}):
            cases, runs = inputs()
            runs[0]['answer'] = answer
            with self.subTest(answer=answer), self.assertRaises(ValueError):
                evaluate_quality(cases, runs)

    def test_nan_infinite_negative_boolean_latency_rejected(self):
        for latency in (float('nan'), float('inf'), -1, True, '12'):
            cases, runs = inputs()
            runs[0]['latency_ms'] = latency
            with self.subTest(latency=latency), self.assertRaises(ValueError):
                evaluate_quality(cases, runs)

    def test_invalid_cases_and_k_rejected(self):
        for update in ({'answerable':1}, {'group_ids':[]}, {'required_aspects':[]},
                       {'judgments':{'a':True}}, {'judgments':{'a':4}}, {'split':'random'},
                       {'label_source':''}, {'judgments':{}}, {'judgments':{'a':0}}):
            cases, runs = inputs()
            cases[0].update(update)
            with self.subTest(update=update), self.assertRaises(ValueError):
                evaluate_quality(cases, runs)
        for k in (0, True, -1, 1.5):
            with self.subTest(k=k), self.assertRaises(ValueError):
                evaluate_quality(*inputs(), k=k)

    def test_cli_fingerprints_inputs_and_refuses_overwrite(self):
        cases, runs = inputs()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root/'cases.json').write_text(json.dumps(cases), encoding='utf-8')
            (root/'runs.json').write_text(json.dumps(runs), encoding='utf-8')
            command = [sys.executable, str(Path(__file__).with_name('quality.py')),
                       '--cases',str(root/'cases.json'),'--runs',str(root/'runs.json'),'--output']
            ok = subprocess.run(command+[str(root/'report.json')], capture_output=True, text=True)
            self.assertEqual(ok.returncode, 0, ok.stderr)
            report = json.loads((root/'report.json').read_text(encoding='utf-8'))
            self.assertEqual(len(report['input_sha256']['cases']), 64)
            self.assertNotIn('Vì sao shop', json.dumps(report))
            before = (root/'cases.json').read_bytes()
            bad = subprocess.run(command+[str(root/'cases.json')], capture_output=True)
            self.assertNotEqual(bad.returncode, 0)
            self.assertEqual((root/'cases.json').read_bytes(), before)

    def test_published_synthetic_fixture(self):
        root = Path(__file__).resolve().parents[2] / 'evaluation' / 'research-quality'
        cases = json.loads((root/'vi-synthetic-cases.json').read_text(encoding='utf-8'))
        runs = json.loads((root/'vi-synthetic-runs.json').read_text(encoding='utf-8'))
        report = evaluate_quality(cases, runs, 3)
        self.assertEqual(report['answers']['queries'], 6)
        self.assertEqual(report['review_sources'], ['synthetic'])
        self.assertGreater(report['answers']['unsafe_answer_rate'], 0)
        self.assertLess(report['answers']['claim_support_rate'], 1)


if __name__ == '__main__':
    unittest.main()
