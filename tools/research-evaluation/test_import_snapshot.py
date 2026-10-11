import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from import_snapshot import unpack
from paired import prepare

ROOT = Path(__file__).resolve().parents[2]


class ImportSnapshotTests(unittest.TestCase):
    def setUp(self):
        self.case = json.loads((ROOT / 'evaluation/research-quality/vi-paired-cases.json').read_text(encoding='utf-8'))[0]
        self.pair = json.loads((ROOT / 'evaluation/research-quality/vi-paired-outputs.json').read_text(encoding='utf-8'))[0]
        draft = copy.deepcopy(self.case)
        draft.update(answerable=None, required_aspects=[], label_source='pending', slice='pending', split='development',
                     judgments={c['id']: None for c in draft['context']})
        pair = copy.deepcopy(self.pair)
        pair['provenance'] = 'recorded-output'  # Simulated API contract, not a real provider output.
        self.bundle = {'schema_version': 1, 'kind': 'topic-evaluation-export', 'labeling_status': 'pending-human-review',
                       'cases': [draft], 'pairs': [pair]}

    def test_import_preserves_snapshots_and_labels_remain_pending(self):
        original = copy.deepcopy(self.bundle)
        cases, pairs = unpack([self.bundle])
        self.assertEqual(self.bundle, original)
        self.assertEqual(pairs[0], self.bundle['pairs'][0])
        self.assertIsNone(cases[0]['answerable'])
        with self.assertRaises(ValueError):
            prepare(cases, pairs, 'all')
        reviewed = copy.deepcopy(cases)
        for key in ('answerable', 'required_aspects', 'label_source', 'slice', 'judgments'):
            reviewed[0][key] = self.case[key]
        packet, _ = prepare(reviewed, pairs, 'all')
        self.assertEqual(len(packet['cases']), 1)

    def test_duplicate_snapshot_cannot_be_counted_twice(self):
        with self.assertRaises(ValueError):
            unpack([self.bundle, self.bundle])

    def test_missing_context_and_mismatched_provenance_fail(self):
        for change in ('context', 'provenance', 'question', 'prelabel', 'canonical'):
            with self.subTest(change=change):
                b = copy.deepcopy(self.bundle)
                if change == 'context':
                    b['cases'][0]['context'] = []
                elif change == 'provenance':
                    b['pairs'][0]['synthesis']['topicSynthesis']['answerIds'][0] = 'different'
                elif change == 'question':
                    b['cases'][0]['question'] = 'Different question'
                elif change == 'prelabel':
                    b['cases'][0]['answerable'] = True
                else:
                    for a in b['pairs'][0]['source_answers']:
                        a['cache'] = {'sourceId': 'same-original'}
                with self.assertRaises(ValueError):
                    unpack([b])

    def test_cli_never_overwrites_annotation_work(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            path = root / 'export.json'
            path.write_text(json.dumps(self.bundle), encoding='utf-8')
            cmd = [sys.executable, str(Path(__file__).with_name('import_snapshot.py')), str(path), '--output-dir', str(root / 'draft')]
            self.assertEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
            output = root / 'draft/cases.draft.json'
            output.write_text('review work', encoding='utf-8')
            self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
            self.assertEqual(output.read_text(encoding='utf-8'), 'review work')
