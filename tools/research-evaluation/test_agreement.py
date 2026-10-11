import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from agreement import compare, summarize
from annotate import packet_from_drafts, blank_labels
from paired import digest

ROOT = Path(__file__).resolve().parents[2]


class AgreementTests(unittest.TestCase):
    def setUp(self):
        self.original = json.loads((ROOT / 'evaluation/research-quality/vi-paired-cases.json').read_text(encoding='utf-8'))
        self.drafts = copy.deepcopy(self.original)
        for c in self.drafts:
            c.update(answerable=None, required_aspects=[], slice='pending', label_source='pending', judgments={v['id']: None for v in c['context']})
        self.left = blank_labels(packet_from_drafts(self.drafts)); self.left['reviewer'] = 'Reviewer A'
        self.right = copy.deepcopy(self.left); self.right['reviewer'] = 'Reviewer B'

    def fill(self):
        for labels in (self.left, self.right):
            for c in self.original:
                for field in ('answerable', 'required_aspects', 'slice', 'split', 'judgments'):
                    labels['cases'][c['id']][field] = copy.deepcopy(c[field])

    def test_pending_is_unknown_not_agreement_and_inputs_unchanged(self):
        before = copy.deepcopy([self.drafts, self.left, self.right])
        report = compare(self.drafts, self.left, self.right)
        for name in ('answerability', 'relevance'):
            self.assertIsNone(report['summary'][name]['exact_agreement'])
            self.assertEqual(report['summary'][name]['paired'], 0)
            self.assertEqual(report['summary'][name]['paired_coverage'], 0)
        self.assertEqual(report['summary']['cases_with_pending'], len(self.drafts))
        self.assertEqual(before, [self.drafts, self.left, self.right])

    def test_partial_coverage_never_uses_missing_labels_as_zero(self):
        row = self.left['cases'][self.drafts[0]['id']]; other = self.right['cases'][self.drafts[0]['id']]
        ids = list(row['judgments']); row['judgments'][ids[0]] = 0; other['judgments'][ids[0]] = 0
        row['judgments'][ids[1]] = 3; other['judgments'][ids[1]] = 1
        row['judgments'][ids[2]] = 2
        report = compare(self.drafts, self.left, self.right); metric = report['summary']['relevance']
        self.assertEqual(metric['paired'], 2); self.assertEqual(metric['exact_agreement'], .5)
        self.assertEqual(metric['matrix'][0][0], 1); self.assertEqual(metric['matrix'][3][1], 1)
        self.assertEqual(metric['pending'], metric['total'] - 2)

    def test_full_agreement_is_not_gold_and_aspect_order_is_ignored(self):
        self.fill(); self.right['cases'][self.drafts[0]['id']]['required_aspects'].reverse()
        report = compare(self.drafts, self.left, self.right)
        self.assertEqual(report['summary']['relevance']['exact_agreement'], 1)
        self.assertEqual(report['summary']['cases_with_disagreement'], 0)
        self.assertEqual(report['summary']['cases_with_completion_issues'], 0)
        self.assertNotIn('consensus', report); self.assertNotIn('passed', report)
        self.assertEqual(report['cases'][0]['fields']['required_aspects']['state'], 'agreed')

    def test_equivalent_wording_not_auto_merged_and_inconsistent_labels_flagged(self):
        self.fill(); key = self.drafts[0]['id']; self.right['cases'][key]['required_aspects'][0] = 'Another wording'
        report = compare(self.drafts, self.left, self.right)
        self.assertEqual(report['cases'][0]['fields']['required_aspects']['state'], 'disagreed')
        for labels in (self.left, self.right): labels['cases'][key]['answerable'] = False
        report = compare(self.drafts, self.left, self.right)
        self.assertEqual(set(report['cases'][0]['completion_issues']), {'left', 'right'})

    def test_distinct_reviewers_and_exact_schema_required_even_when_partial(self):
        for kind in ('identity', 'hash', 'bool-grade', 'missing', 'case-extra'):
            with self.subTest(kind=kind):
                right = copy.deepcopy(self.right); row = right['cases'][self.drafts[0]['id']]
                if kind == 'identity': right['reviewer'] = ' reviewer a '
                elif kind == 'hash': right['draft_sha256'] = 'wrong'
                elif kind == 'bool-grade': row['judgments'][next(iter(row['judgments']))] = True
                elif kind == 'missing': row['judgments'].pop(next(iter(row['judgments'])))
                else: row['answer_json'] = 'forged'
                with self.assertRaises(ValueError): compare(self.drafts, self.left, right)

    def test_split_leakage_visible_even_when_both_reviewers_agree(self):
        self.fill(); self.drafts[1]['group_ids'] = self.drafts[0]['group_ids']
        for labels in (self.left, self.right):
            labels['draft_sha256'] = digest(self.drafts); labels['cases'][self.drafts[1]['id']]['split'] = 'development'
        report = compare(self.drafts, self.left, self.right)
        self.assertEqual(report['summary']['cases_with_disagreement'], 0)
        self.assertEqual(len(report['split_conflicts']['left']), 1)
        self.assertEqual(len(report['split_conflicts']['right']), 1)

    def test_summary_with_no_items_has_no_fake_perfect_rate(self):
        summary = summarize([], [0, 1, 2, 3])
        self.assertIsNone(summary['exact_agreement']); self.assertIsNone(summary['paired_coverage'])

    def test_cli_private_context_only_in_html_and_never_overwrites(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); attack = '</script><img src=x onerror=alert(1)>'
            self.drafts[0]['context'][0]['text'] = 'PRIVATE_SOURCE ' + attack
            for labels in (self.left, self.right):
                labels['draft_sha256'] = digest(self.drafts); labels['cases'][self.drafts[0]['id']]['notes'] = 'PRIVATE_NOTE'
            for name, value in [('cases', self.drafts), ('left', self.left), ('right', self.right)]:
                (root / (name + '.json')).write_text(json.dumps(value), encoding='utf-8')
            cmd = [sys.executable, str(Path(__file__).with_name('agreement.py')), '--cases', str(root / 'cases.json'),
                   '--left', str(root / 'left.json'), '--right', str(root / 'right.json'), '--output-dir', str(root / 'report')]
            result = subprocess.run(cmd, capture_output=True, text=True); self.assertEqual(result.returncode, 0, result.stderr)
            report = (root / 'report/agreement.json').read_text(encoding='utf-8'); html = (root / 'report/agreement.html').read_text(encoding='utf-8')
            self.assertNotIn('PRIVATE_SOURCE', report); self.assertNotIn('PRIVATE_NOTE', report); self.assertNotIn(attack, html)
            self.assertIn('PRIVATE_SOURCE', html); self.assertNotIn('PRIVATE_NOTE', html)
            self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
            self.assertEqual(report, (root / 'report/agreement.json').read_text(encoding='utf-8'))
