import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from paired import prepare, review_template, score, digest

ROOT = Path(__file__).resolve().parents[2]


class PairedTests(unittest.TestCase):
    def setUp(self):
        self.cases = json.loads((ROOT / 'evaluation/research-quality/vi-paired-cases.json').read_text(encoding='utf-8'))
        self.pairs = json.loads((ROOT / 'evaluation/research-quality/vi-paired-outputs.json').read_text(encoding='utf-8'))
        self.packet, self.key = prepare(self.cases, self.pairs)
        self.reviews = [review_template(self.packet, reviewer, 'synthetic') for reviewer in ('one', 'two')]

    def fill(self, value=True):
        for review in self.reviews:
            for case in review['cases'].values():
                for candidate in case['candidates'].values():
                    for labels in candidate.values():
                        for key in labels:
                            labels[key] = value

    def test_unreviewed_stays_unknown_and_report_excludes_raw_text(self):
        report = score(self.packet, self.key, self.reviews)
        self.assertEqual(8, len(report['cases']))
        self.assertEqual(0, report['paired_aspect_cases'])
        self.assertIsNone(report['mean_paired_aspect_delta'])
        self.assertEqual(8, report['preference_counts']['pending'])
        for row in report['cases']:
            for candidate in row['candidates'].values():
                self.assertIsNone(candidate['claim_support_rate'])
                self.assertEqual(0, candidate['review_coverage'])
        self.assertNotIn(self.cases[0]['question'], json.dumps(report, ensure_ascii=False))
        self.assertNotIn(self.cases[0]['context'][0]['text'], json.dumps(report, ensure_ascii=False))

    def test_title_overview_and_abstention_explanation_are_reviewable(self):
        fields = {c['field'] for v in self.packet['cases'][0]['candidates'].values() for s in v['sections'] for c in s['claims']}
        self.assertTrue({'title', 'overview', 'observation'}.issubset(fields))
        abstentions = [c for row in self.packet['cases'] for v in row['candidates'].values() for s in v['sections'] for c in s['claims'] if c['kind'] == 'abstention']
        self.assertEqual(1, len(abstentions))

    def test_hypotheses_never_get_factual_support_labels(self):
        for case in self.packet['cases']:
            for alias, candidate in case['candidates'].items():
                for section in candidate['sections']:
                    for claim in section['claims']:
                        if claim['kind'] == 'hypothesis':
                            self.assertNotIn(claim['id'], self.reviews[0]['cases'][case['id']]['candidates'][alias]['claims'])

    def test_wrong_provenance_and_duplicate_canonical_rejected(self):
        self.pairs[0]['synthesis']['topicSynthesis']['answerIds'][0] = 'foreign'
        with self.assertRaises(ValueError): prepare(self.cases, self.pairs)
        self.setUp()
        self.pairs[0]['source_answers'][1]['cache'] = {'sourceId': self.pairs[0]['source_answers'][0]['id']}
        with self.assertRaises(ValueError): prepare(self.cases, self.pairs)

    def test_context_leakage_checked_before_split_filter(self):
        other = copy.deepcopy(self.cases[0]); other.update(id='dev', split='development', group_ids=['separate'], judgments={'new': 1})
        other['context'].append({'id': 'new', 'text': 'New context'})
        with self.assertRaisesRegex(ValueError, 'Context/parent leaks'): prepare(self.cases + [other], self.pairs)

    def test_missing_pair_failed_output_and_extra_case_not_dropped(self):
        with self.assertRaises(ValueError): prepare(self.cases, self.pairs[:-1])
        self.pairs[0]['execution_status'] = 'failed'; self.pairs[0]['synthesis'] = None
        packet, key = prepare(self.cases, self.pairs)
        reviews = [review_template(packet, r, 'synthetic') for r in ('one', 'two')]
        report = score(packet, key, reviews)
        candidate = report['cases'][0]['candidates']['synthesis']
        self.assertFalse(candidate['completed']); self.assertIsNone(candidate['false_abstention'])
        alias = next(a for a, role in key['cases'][self.cases[0]['id']]['roles'].items() if role == 'synthesis')
        reviews[0]['cases'][self.cases[0]['id']]['candidates'][alias]['checks']['answers_scope'] = True
        with self.assertRaises(ValueError): score(packet, key, reviews)

    def test_disagreement_not_majority_or_automatic_pass(self):
        case = self.reviews[0]['cases'][self.cases[0]['id']]['candidates']['A']
        key = next(iter(case['claims']))
        case['claims'][key] = True
        self.reviews[1]['cases'][self.cases[0]['id']]['candidates']['A']['claims'][key] = False
        report = score(self.packet, self.key, self.reviews)
        self.assertEqual(1, report['disagreements'])
        role = self.key['cases'][self.cases[0]['id']]['roles']['A']
        self.assertEqual(0, report['cases'][0]['candidates'][role]['reviewed_claims'])

    def test_paired_delta_requires_complete_aspect_labels_for_both(self):
        self.fill()
        case_id = self.cases[0]['id']; alias = next(a for a, r in self.key['cases'][case_id]['roles'].items() if r == 'synthesis')
        aspect = self.cases[0]['required_aspects'][0]
        for review in self.reviews: review['cases'][case_id]['candidates'][alias]['aspects'][aspect] = False
        report = score(self.packet, self.key, self.reviews)
        self.assertEqual(6, report['paired_aspect_cases'])
        self.assertLess(report['mean_paired_aspect_delta'], 0)
        self.reviews[0]['cases'][case_id]['candidates'][alias]['aspects'][aspect] = None
        report = score(self.packet, self.key, self.reviews)
        self.assertEqual(5, report['paired_aspect_cases']); self.assertEqual(0, report['mean_paired_aspect_delta'])

    def test_preference_requires_two_agreements_and_decodes_private_key(self):
        case_id = self.cases[0]['id']; role = self.key['cases'][case_id]['roles']['A']
        for review in self.reviews: review['cases'][case_id]['preference'] = 'A'
        self.assertEqual(1, score(self.packet, self.key, self.reviews)['preference_counts'][role])
        self.reviews[1]['cases'][case_id]['preference'] = 'B'
        report = score(self.packet, self.key, self.reviews)
        self.assertEqual(8, report['preference_counts']['pending']); self.assertEqual(1, report['disagreements'])

    def test_no_support_without_original_quote_context(self):
        self.pairs[0]['synthesis']['findings'][0]['evidence'][0]['quote'] = 'Invented quote'
        self.packet, self.key = prepare(self.cases, self.pairs)
        self.reviews = [review_template(self.packet, r, 'synthetic') for r in ('one', 'two')]
        self.fill()
        with self.assertRaisesRegex(ValueError, 'original matching citations'): score(self.packet, self.key, self.reviews)

    def test_review_identity_packet_and_label_types(self):
        bad = copy.deepcopy(self.reviews); bad[1]['reviewer'] = ' ONE '
        with self.assertRaises(ValueError): score(self.packet, self.key, bad)
        bad = copy.deepcopy(self.reviews); bad[0]['packet_sha256'] = 'wrong'
        with self.assertRaises(ValueError): score(self.packet, self.key, bad)
        bad = copy.deepcopy(self.reviews); bad[0]['cases'][self.cases[0]['id']]['candidates']['A']['checks']['answers_scope'] = 1
        with self.assertRaises(ValueError): score(self.packet, self.key, bad)
        bad = copy.deepcopy(self.reviews); del bad[0]['cases'][self.cases[0]['id']]
        with self.assertRaises(ValueError): score(self.packet, self.key, bad)

    def test_packet_has_no_method_mapping_or_source_run_ids(self):
        raw = json.dumps(self.packet)
        self.assertNotIn('"baseline"', raw); self.assertNotIn('"synthesis"', raw)
        self.assertNotIn(self.pairs[0]['source_answers'][0]['id'], raw)
        packet2, key2 = prepare(self.cases, self.pairs)
        self.assertEqual(digest(self.packet), digest(packet2)); self.assertEqual(self.key, key2)

    def test_cli_prepares_html_without_overwriting_and_scores_pending(self):
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder)
            command = [sys.executable, str(Path(__file__).with_name('paired.py')), 'prepare', '--cases', str(ROOT/'evaluation/research-quality/vi-paired-cases.json'), '--pairs', str(ROOT/'evaluation/research-quality/vi-paired-outputs.json'), '--output-dir', str(out), '--review-source', 'synthetic']
            result = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(0, result.returncode, result.stderr)
            self.assertIn('QUALITY REVIEW', (out/'review.html').read_text(encoding='utf-8'))
            original = (out/'review-a.json').read_bytes()
            self.assertNotEqual(0, subprocess.run(command, capture_output=True).returncode)
            self.assertEqual(original, (out/'review-a.json').read_bytes())
            result = subprocess.run([sys.executable, str(Path(__file__).with_name('paired.py')), 'score', '--packet', str(out/'packet.json'), '--key', str(out/'private-key.json'), '--review-a', str(out/'review-a.json'), '--review-b', str(out/'review-b.json'), '--output', str(out/'report.json')], capture_output=True, text=True)
            self.assertEqual(0, result.returncode, result.stderr)
            self.assertIsNone(json.loads((out/'report.json').read_text())['mean_paired_aspect_delta'])


if __name__ == '__main__':
    unittest.main()
