import copy
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from annotate import packet_from_drafts, blank_labels, finalize
from paired import digest
from retrieval_snapshot import unpack, score


def bundle():
    def source(identifier, kind, body, post='p', parent=None):
        return dict(id=identifier, kind=kind, text=body, title=None, body=body, post_id=post, parent_id=parent,
                    source='facebook', version=2, observation_hash='a' * 64, score=9999,
                    text_sha256=hashlib.sha256(body.encode()).hexdigest())
    def stamp(identifier, **kwargs):
        return dict(id=identifier, version=2, hash='a' * 64, **kwargs)
    return dict(schema_version=1, kind='retrieval-evaluation-export', labeling_status='pending-human-review',
                receipt_id='11111111-1111-1111-1111-111111111111', original_run_id='11111111-1111-1111-1111-111111111111',
                cached=False, execution_state='Complete', question={'q': 'Đối soát đơn hàng có khó khăn gì?'},
                context_scope='trace-verified-source-rows-not-full-threads',
                context=[source('p', 'Post', 'Tôi nhập lại số liệu.'), source('c', 'Comment', 'K mất tiền nhưng tốn 2h.', parent='p'),
                         source('d', 'Comment', 'Bên tôi không bị.', parent='c')],
                trace=dict(schemaVersion=1, method='retrieval-trace-v1', stage='SamplePacked',
                           posts=[stamp('p', lexicalRank=1, mentionRank=None, localRank=None, fusionRank=1, catalogRank=1,
                                        fusionScore=1 / 61, decision='SelectedByModel')],
                           seeds=[stamp('c', postId='p', rank=1, paths=['lexical'])],
                           catalogExamples=[stamp('d', postId='p', rank=1, paths=['catalog-example'])],
                           comments=[stamp('c', postId='p', selectionRank=1, priority=99, decision='Packed:anchor'),
                                     stamp('d', postId='p', selectionRank=None, priority=1, decision='NotSelectedBySampler')],
                           packed=[stamp('p', postId='p', field='body', characters=20, role='Post'),
                                   stamp('c', postId='p', field='body', characters=20, role='SelectedComment')]))


class RetrievalSnapshotTests(unittest.TestCase):
    def reviewed(self, cases):
        labels = blank_labels(packet_from_drafts(cases)); labels['reviewer'] = 'fixture-reviewer'
        for case in cases:
            labels['cases'][case['id']].update(answerable=True, required_aspects=['thời gian nhập lại'], slice='feedback-teencode',
                                              judgments={'p': 3, 'c': 3, 'd': 2})
        return finalize(cases, labels)[0]

    def test_import_keeps_unknown_labels_and_source_only_form_hides_engagement_and_model_choices(self):
        export = bundle(); original = copy.deepcopy(export)
        cases, attempts = unpack([export])
        self.assertEqual(export, original)
        self.assertIsNone(cases[0]['answerable'])
        self.assertTrue(all(v is None for v in cases[0]['judgments'].values()))
        packet = packet_from_drafts(cases)
        serialized = json.dumps(packet)
        for private in ('9999', 'SelectedByModel', 'Packed:anchor', 'priority', 'fusionScore'):
            self.assertNotIn(private, serialized)
        self.assertEqual(cases[0]['context'][1]['parent_id'], 'c')  # c,d,p sorted; context survives
        self.assertEqual(attempts['attempts'][0]['methods']['selected-comments'], ['c'])
        with self.assertRaises(ValueError):
            score(cases, attempts, 'catalog-posts')

    def test_post_and_comment_denominators_are_separate_and_input_order_is_explicit(self):
        cases, attempts = unpack([bundle()]); reviewed = self.reviewed(cases)
        posts = score(reviewed, attempts, 'catalog-posts')
        comments = score(reviewed, attempts, 'selected-comments')
        self.assertEqual(posts['recall'], 1)
        self.assertEqual(comments['recall'], .5)
        self.assertEqual(comments['unit'], 'comments')
        self.assertIn('catalog order', comments['order_meaning'])
        self.assertIn('trace-observed', comments['limitation'])

    def test_cache_receipts_do_not_create_duplicate_cases(self):
        a, b = bundle(), bundle()
        b.update(cached=True, receipt_id='22222222-2222-2222-2222-222222222222')
        self.assertEqual(unpack([a])[0][0]['id'], unpack([b])[0][0]['id'])
        with self.assertRaises(ValueError):
            unpack([a, b])

    def test_pending_and_changed_snapshots_or_extra_sources_are_rejected(self):
        for change in ('revision', 'text', 'hash', 'extra', 'missing', 'kind', 'duplicate', 'schema', 'stale', 'rank', 'nan', 'bool', 'section'):
            with self.subTest(change=change):
                b = bundle()
                if change == 'revision': b['context'][0]['version'] = 3
                elif change == 'text': b['context'][0].update(text='edited', body='edited')
                elif change == 'hash': b['context'][0]['observation_hash'] = 'b' * 64
                elif change == 'extra': b['context'].append(b['context'][0] | {'id': 'extra'})
                elif change == 'missing': b['context'].pop()
                elif change == 'kind': b['context'][0]['kind'] = 'Comment'
                elif change == 'duplicate': b['trace']['comments'].append(b['trace']['comments'][0])
                elif change == 'schema': b['labeling_status'] = 'human-adjudicated'
                elif change == 'stale': b['execution_state'] = 'Stale'
                elif change == 'rank': b['trace']['posts'][0]['catalogRank'] = -1
                elif change == 'nan': b['trace']['posts'][0]['fusionScore'] = float('nan')
                elif change == 'bool': b['trace']['posts'][0]['fusionRank'] = True
                else: b['trace']['comments'] = {}
                with self.assertRaises(ValueError): unpack([b])

    def test_failed_selection_has_retrieval_metrics_but_unobserved_sampling_is_unknown(self):
        b = bundle(); b['execution_state'] = 'Failed'; b['trace']['stage'] = 'CatalogPrepared'
        b['trace']['posts'][0]['decision'] = 'CatalogCandidate'; b['trace']['comments'] = []; b['trace']['packed'] = []
        cases, attempts = unpack([b]); reviewed = self.reviewed(cases)
        selected = score(reviewed, attempts, 'selected-posts')
        self.assertIsNone(selected['recall']); self.assertEqual(selected['queries'], 0)
        self.assertEqual(selected['skipped'][0]['reason'], 'stage-not-observed')
        self.assertEqual(score(reviewed, attempts, 'catalog-posts')['recall'], 1)
        self.assertEqual(next(iter(selected['execution_states'].values())), 'Failed')

    def test_edited_context_ranks_units_and_nonhuman_labels_cannot_silently_score(self):
        cases, attempts = unpack([bundle()]); reviewed = self.reviewed(cases)
        for field in ('question', 'context', 'groups', 'labels', 'blank-reviewer', 'ranked', 'units', 'unit-string', 'observed', 'manifest'):
            with self.subTest(field=field):
                c, a = copy.deepcopy(reviewed), copy.deepcopy(attempts)
                if field == 'question': c[0]['question'] = 'Different question'
                elif field == 'context': c[0]['context'][0]['text'] = 'Changed'
                elif field == 'groups': c[0]['group_ids'] = ['unrelated']
                elif field == 'labels': c[0]['label_source'] = 'rule:auto'
                elif field == 'blank-reviewer': c[0]['label_source'] = 'human:'
                elif field == 'ranked': a['attempts'][0]['methods']['catalog-posts'] = ['p', 'p']
                elif field == 'units': a['attempts'][0]['units']['posts'].append('unknown')
                elif field == 'unit-string': a['attempts'][0]['units']['posts'] = 'p'
                elif field == 'observed': a['attempts'][0]['observed']['catalog-posts'] = None
                else: a['draft_sha256'] = 'invalid'
                with self.assertRaises(ValueError): score(c, a, 'catalog-posts')

    def test_split_leakage_is_checked_before_selected_split(self):
        first, second = bundle(), bundle()
        second.update(receipt_id='22222222-2222-2222-2222-222222222222', original_run_id='22222222-2222-2222-2222-222222222222')
        cases, attempts = unpack([first, second]); reviewed = self.reviewed(cases); reviewed[1]['split'] = 'test'
        with self.assertRaises(ValueError): score(reviewed, attempts, 'catalog-posts', split='test')

    def test_cli_roundtrip_annotation_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); export = root / 'export.json'; export.write_text(json.dumps(bundle()), encoding='utf-8')
            script = str(Path(__file__).with_name('retrieval_snapshot.py'))
            cmd = [sys.executable, script, 'import', str(export), '--output-dir', str(root / 'draft')]
            self.assertEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
            cases = json.loads((root / 'draft/cases.draft.json').read_text(encoding='utf-8'))
            reviewed = root / 'reviewed.json'; reviewed.write_text(json.dumps(self.reviewed(cases)), encoding='utf-8')
            score_cmd = [sys.executable, script, 'score', '--cases', str(reviewed), '--attempts', str(root / 'draft/attempts.json'),
                         '--method', 'selected-comments', '--output', str(root / 'report.json')]
            self.assertEqual(subprocess.run(score_cmd, capture_output=True).returncode, 0)
            self.assertEqual(json.loads((root / 'report.json').read_text(encoding='utf-8'))['recall'], .5)
            (root / 'draft/cases.draft.json').write_text('work in progress')
            self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
            self.assertEqual((root / 'draft/cases.draft.json').read_text(), 'work in progress')
            self.assertNotEqual(subprocess.run(score_cmd, capture_output=True).returncode, 0)


if __name__ == '__main__':
    unittest.main()
