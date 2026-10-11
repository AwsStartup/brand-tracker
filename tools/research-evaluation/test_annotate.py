import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from annotate import packet_from_drafts, blank_labels, finalize
from paired import prepare

ROOT = Path(__file__).resolve().parents[2]


class AnnotationTests(unittest.TestCase):
    def setUp(self):
        self.reviewed = json.loads((ROOT / 'evaluation/research-quality/vi-paired-cases.json').read_text(encoding='utf-8'))
        self.pairs = json.loads((ROOT / 'evaluation/research-quality/vi-paired-outputs.json').read_text(encoding='utf-8'))
        self.drafts = copy.deepcopy(self.reviewed)
        for c in self.drafts:
            c.update(answerable=None, required_aspects=[], slice='pending', label_source='pending',
                     judgments={v['id']: None for v in c['context']})
        self.packet = packet_from_drafts(self.drafts)
        self.labels = blank_labels(self.packet)
        self.labels['reviewer'] = 'fixture-reviewer'

    def filled(self):
        labels = copy.deepcopy(self.labels)
        for c in self.reviewed:
            for field in ('answerable', 'required_aspects', 'slice', 'split', 'judgments'):
                labels['cases'][c['id']][field] = copy.deepcopy(c[field])
        return labels

    def test_packet_excludes_model_output_and_labels(self):
        draft = copy.deepcopy(self.drafts)
        draft[0]['answer_json'] = 'SECRET_MODEL_ANSWER'
        draft[0]['context'][0]['model_label'] = 'SECRET_MODEL_LABEL'
        packet = packet_from_drafts(draft)
        self.assertNotIn('SECRET_MODEL', json.dumps(packet))
        self.assertNotIn('answerable', packet['cases'][0])
        self.assertIsNone(self.labels['cases'][draft[0]['id']]['answerable'])
        with self.assertRaisesRegex(ValueError, 'pending'):
            finalize(self.drafts, self.labels)

    def test_valid_labels_preserve_context_scope_and_feed_ab_review(self):
        labels = self.filled()
        labels['cases'][self.drafts[0]['id']]['notes'] = 'Fixture annotation; not human accuracy data'
        reviewed, audit = finalize(self.drafts, labels)
        self.assertEqual(reviewed[0]['context'], self.drafts[0]['context'])
        self.assertEqual(reviewed[0]['question'], self.drafts[0]['question'])
        self.assertEqual(reviewed[0]['label_source'], 'human:fixture-reviewer')
        self.assertIn('Fixture annotation', audit['notes'][reviewed[0]['id']])
        packet, _ = prepare(reviewed, self.pairs)
        self.assertEqual(len(packet['cases']), len(self.drafts))
        self.assertIsNone(self.drafts[0]['answerable'])

    def test_wrong_draft_missing_extra_or_forged_fields_fail(self):
        for kind in ('hash', 'missing', 'extra', 'question', 'reviewer'):
            with self.subTest(kind=kind):
                labels = self.filled()
                if kind == 'hash': labels['draft_sha256'] = 'wrong'
                elif kind == 'missing': labels['cases'].pop(self.drafts[0]['id'])
                elif kind == 'extra': labels['cases']['unknown'] = {}
                elif kind == 'question': labels['cases'][self.drafts[0]['id']]['question'] = 'rewritten'
                else: labels['reviewer'] = '   '
                with self.assertRaises(ValueError): finalize(self.drafts, labels)

    def test_incomplete_invalid_and_inconsistent_labels_fail(self):
        for kind in ('unknown', 'bool-grade', 'range', 'no-aspect', 'false-with-aspect', 'no-evidence', 'duplicate-aspect', 'pending-slice'):
            with self.subTest(kind=kind):
                labels = self.filled(); row = labels['cases'][self.drafts[0]['id']]; first = next(iter(row['judgments']))
                if kind == 'unknown': row['judgments'][first] = None
                elif kind == 'bool-grade': row['judgments'][first] = True
                elif kind == 'range': row['judgments'][first] = 4
                elif kind == 'no-aspect': row['required_aspects'] = []
                elif kind == 'false-with-aspect': row['answerable'] = False
                elif kind == 'no-evidence': row['judgments'] = {k: 0 for k in row['judgments']}
                elif kind == 'duplicate-aspect': row['required_aspects'] *= 2
                else: row['slice'] = 'pending'
                with self.assertRaises(ValueError): finalize(self.drafts, labels)

    def test_shared_conversation_or_context_cannot_cross_splits(self):
        for kind in ('group', 'context'):
            with self.subTest(kind=kind):
                drafts = copy.deepcopy(self.drafts)
                if kind == 'group': drafts[1]['group_ids'] = drafts[0]['group_ids']
                else:
                    c = copy.deepcopy(drafts[0]['context'][0]); drafts[1]['context'].append(c); drafts[1]['judgments'][c['id']] = None
                labels = self.filled(); labels['draft_sha256'] = packet_from_drafts(drafts)['draft_sha256']
                labels['cases'][drafts[1]['id']]['split'] = 'development'
                if kind == 'context': labels['cases'][drafts[1]['id']]['judgments'][c['id']] = 0
                with self.assertRaisesRegex(ValueError, 'leaks'):
                    finalize(drafts, labels)

    def test_finalize_cli_outputs_feed_paired_prepare_and_keep_audit(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for name, value in [('drafts', self.drafts), ('labels', self.filled()), ('pairs', self.pairs)]:
                (root / (name + '.json')).write_text(json.dumps(value), encoding='utf-8')
            cmd = [sys.executable, str(Path(__file__).with_name('annotate.py')), 'finalize',
                   '--cases', str(root / 'drafts.json'), '--labels', str(root / 'labels.json'),
                   '--output-dir', str(root / 'final')]
            result = subprocess.run(cmd, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            reviewed = root / 'final/cases.reviewed.json'
            audit = json.loads((root / 'final/annotation-audit.json').read_text(encoding='utf-8'))
            self.assertEqual(audit['reviewer'], 'fixture-reviewer')
            self.assertEqual(subprocess.run([sys.executable, str(Path(__file__).with_name('paired.py')), 'prepare',
                '--cases', str(reviewed), '--pairs', str(root / 'pairs.json'), '--review-source', 'synthetic',
                '--output-dir', str(root / 'ab')], capture_output=True).returncode, 0)
            before = reviewed.read_bytes()
            self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
            self.assertEqual(before, reviewed.read_bytes())

    def test_cli_escape_and_no_overwrite_or_partial_finalization(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); drafts = copy.deepcopy(self.drafts)
            attack = '</script><img src=x onerror=alert(1)>'
            drafts[0]['context'][0]['text'] += attack
            path = root / 'drafts.json'; path.write_text(json.dumps(drafts), encoding='utf-8')
            cmd = [sys.executable, str(Path(__file__).with_name('annotate.py'))]
            args = ['--cases', str(path), '--output-dir', str(root / 'form')]
            self.assertEqual(subprocess.run(cmd + ['prepare'] + args, capture_output=True).returncode, 0)
            html = (root / 'form/annotate.html').read_text(encoding='utf-8')
            self.assertNotIn(attack, html); self.assertIn('connect-src \'none\'', html)
            self.assertNotEqual(subprocess.run(cmd + ['prepare'] + args, capture_output=True).returncode, 0)
            output = root / 'final'
            result = subprocess.run(cmd + ['finalize', '--cases', str(path), '--labels', str(root / 'form/labels.blank.json'), '--output-dir', str(output)], capture_output=True)
            self.assertNotEqual(result.returncode, 0); self.assertFalse(output.exists())
