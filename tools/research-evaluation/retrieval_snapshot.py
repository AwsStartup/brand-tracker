"""Import trace-verified source snapshots and score bounded retrieval, offline."""
import argparse
import copy
import hashlib
import math
from pathlib import Path
from uuid import UUID

from annotate import packet_from_drafts
from evaluate import evaluate
from paired import digest, identifiers, read, write
from quality import validate_cases

METHODS = {
    'lexical-posts': ('posts', 'retrieval rank'),
    'fused-posts': ('posts', 'fusion rank'),
    'catalog-posts': ('posts', 'catalog input order, including recency fill'),
    'selected-posts': ('posts', 'selected posts in catalog order'),
    'seed-comments': ('comments', 'per-post seeds concatenated in catalog order'),
    'selected-comments': ('comments', 'per-post sample concatenated in catalog order'),
    'packed-comments': ('comments', 'first occurrence in synthesis input, including parent context'),
}


def canonical(value):
    if not isinstance(value, str):
        raise ValueError('Run identity must be a UUID')
    return str(UUID(value))


def positive_rank(value, limit):
    if value is not None and (type(value) is not int or not 1 <= value <= limit):
        raise ValueError('Ranks must be positive bounded integers or null')


def unpack(bundles):
    if not isinstance(bundles, list) or not bundles:
        raise ValueError('At least one snapshot is required')
    cases, attempts = [], []
    for bundle in bundles:
        if (bundle.get('schema_version') != 1 or bundle.get('kind') != 'retrieval-evaluation-export'
                or bundle.get('labeling_status') != 'pending-human-review'
                or bundle.get('context_scope') != 'trace-verified-source-rows-not-full-threads'):
            raise ValueError('Expected an original pending retrieval source snapshot')
        origin = canonical(bundle.get('original_run_id'))
        receipt = canonical(bundle.get('receipt_id'))
        if type(bundle.get('cached')) is not bool or (not bundle['cached'] and receipt != origin):
            raise ValueError('Receipt/cache origin mismatch')
        question = (bundle.get('question') or {}).get('q')
        if not isinstance(question, str) or not question.strip():
            raise ValueError('Original question required')
        state = bundle.get('execution_state')
        if state not in ('Running', 'Complete', 'Failed'):
            raise ValueError('Unavailable/stale executions cannot be imported')
        trace = bundle.get('trace')
        if (not isinstance(trace, dict) or trace.get('schemaVersion') != 1
                or trace.get('method') != 'retrieval-trace-v1'
                or trace.get('stage') not in ('Retrieved', 'CatalogPrepared', 'CatalogSelected', 'SamplePacked')):
            raise ValueError('Unknown trace schema or stage')
        names = ('posts', 'seeds', 'comments', 'packed', 'catalogExamples')
        lists = {name: [] if name == 'catalogExamples' and trace.get(name) is None else trace.get(name) for name in names}
        limits = dict(posts=240, seeds=144, comments=9000, packed=1000, catalogExamples=96)
        for name, values in lists.items():
            if not isinstance(values, list) or len(values) > limits[name] or any(not isinstance(v, dict) for v in values):
                raise ValueError('Invalid or oversized trace section')
        context = bundle.get('context')
        if not isinstance(context, list) or not context or len(context) > 11_520 or any(not isinstance(c, dict) for c in context):
            raise ValueError('Nonempty bounded original context required')
        ids = identifiers([c.get('id') for c in context], 'context IDs', True)
        by_id = {c['id']: c for c in context}
        seen = set()
        for name, values in lists.items():
            unique = []
            for row in values:
                identifier = row.get('id')
                if identifier not in ids:
                    raise ValueError('Trace entry is missing its source snapshot')
                source = by_id[identifier]
                stamp = row.get('hash')
                if (not isinstance(stamp, str) or len(stamp) != 64 or any(c not in '0123456789ABCDEFabcdef' for c in stamp)
                        or type(row.get('version')) is not int or row['version'] != source.get('version')
                        or stamp != source.get('observation_hash')):
                    raise ValueError('Source revision does not match trace')
                expected_kind = 'Post' if name == 'posts' else 'Comment' if name in ('seeds', 'comments', 'catalogExamples') else source.get('kind')
                if source.get('kind') != expected_kind or expected_kind not in ('Post', 'Comment'):
                    raise ValueError('Trace unit/source kind mismatch')
                if name != 'posts' and row.get('postId') != source.get('post_id'):
                    raise ValueError('Trace post identity mismatch')
                if name == 'posts':
                    for field, limit in [('lexicalRank', 120), ('mentionRank', 48), ('localRank', 48), ('fusionRank', 216), ('catalogRank', 24)]:
                        positive_rank(row.get(field), limit)
                    score = row.get('fusionScore')
                    if type(score) not in (int, float) or not math.isfinite(score) or score < 0:
                        raise ValueError('Finite fusion score required')
                elif name in ('seeds', 'catalogExamples'):
                    positive_rank(row.get('rank'), 6 if name == 'seeds' else 4)
                    if row.get('rank') is None:
                        raise ValueError('Explicit seed/example order required')
                elif name == 'comments':
                    positive_rank(row.get('selectionRank'), 24)
                else:
                    if row.get('field') not in ('title', 'body'):
                        raise ValueError('Unknown packed field')
                unique.append(identifier if name != 'packed' else identifier + '/' + row['field'])
                seen.add(identifier)
            identifiers(unique, name + ' IDs')
        if seen != ids:
            raise ValueError('Snapshot contains unverified extra source rows')
        for source in context:
            if any(source.get(k) is not None and not isinstance(source[k], str) for k in ('title', 'body')):
                raise ValueError('Original text fields required')
            text = '\n'.join(source[k] for k in ('title', 'body') if source.get(k))
            if source.get('text') != text:
                raise ValueError('Source text does not match its original fields')
            if hashlib.sha256(text.encode()).hexdigest() != source.get('text_sha256'):
                raise ValueError('Original text checksum mismatch')
        # Keep source-only data for reviewers. Engagement, ranks, rules and decisions stay in attempts.json.
        fields = ('id', 'text', 'parent_id', 'post_id', 'source', 'kind', 'published_utc', 'version', 'observation_hash')
        case_id = 'retrieval-' + UUID(origin).hex
        groups = sorted({c.get('post_id') or c['id'] for c in context})
        cases.append({'id': case_id, 'question': question, 'slice': 'pending', 'label_source': 'pending',
                      'split': 'development', 'group_ids': groups, 'answerable': None, 'required_aspects': [],
                      'judgments': {identifier: None for identifier in sorted(ids)},
                      'context': [{key: c[key] for key in fields if key in c} for c in sorted(context, key=lambda c: c['id'])]})
        posts = lists['posts']
        def ranked(field, predicate=lambda p: True):
            rows = [p for p in posts if p.get(field) is not None and predicate(p)]
            ranks = [p[field] for p in rows]
            if len(ranks) != len(set(ranks)):
                raise ValueError('Duplicate post ranks')
            return [p['id'] for p in sorted(rows, key=lambda p: p[field])]
        catalog = ranked('catalogRank')
        catalog_order = {p: i for i, p in enumerate(catalog)}
        def ordered_comments(rows, field):
            selected = [r for r in rows if r.get(field) is not None]
            if any(r.get('postId') not in catalog_order for r in selected):
                raise ValueError('Comment selected outside catalog')
            keys = [(r['postId'], r[field]) for r in selected]
            if len(keys) != len(set(keys)):
                raise ValueError('Duplicate comment order within post')
            return [r['id'] for r in sorted(selected, key=lambda r: (catalog_order[r['postId']], r[field]))]
        orders = {
            'lexical-posts': ranked('lexicalRank'), 'fused-posts': ranked('fusionRank'), 'catalog-posts': catalog,
            'selected-posts': ranked('catalogRank', lambda p: p.get('decision') == 'SelectedByModel'),
            'seed-comments': ordered_comments(lists['seeds'], 'rank'),
            'selected-comments': ordered_comments(lists['comments'], 'selectionRank'),
            'packed-comments': list(dict.fromkeys(p['id'] for p in lists['packed'] if by_id[p['id']]['kind'] == 'Comment')),
        }
        units = {unit: sorted(c['id'] for c in context if c['kind'] == kind) for unit, kind in [('posts', 'Post'), ('comments', 'Comment')]}
        observed = {method: trace['stage'] == 'SamplePacked' if method in ('selected-comments', 'packed-comments') else
                    trace['stage'] in ('CatalogSelected', 'SamplePacked') if method == 'selected-posts' else True for method in METHODS}
        attempts.append({'id': case_id, 'original_run_id': origin, 'receipt_id': receipt, 'cached': bundle['cached'],
                         'execution_state': state, 'stage': trace['stage'], 'units': units, 'methods': orders,
                         'observed': observed, 'retrieval': trace.get('retrieval'), 'source_export_sha256': digest(bundle)})
    identifiers([c['id'] for c in cases], 'canonical case IDs', True)  # Cache copies cannot create extra cases.
    packet_from_drafts(cases)
    return cases, {'schema_version': 1, 'kind': 'retrieval-evaluation-attempts', 'draft_sha256': digest(cases),
                   'drafts': copy.deepcopy(cases), 'attempts': attempts}


def score(cases, recorded, method, k=20, split='all'):
    if method not in METHODS or split not in ('all', 'development', 'test'):
        raise ValueError('Unknown method or split')
    validate_cases(cases)  # Check the complete set for split/evidence leakage before filtering.
    if recorded.get('schema_version') != 1 or recorded.get('kind') != 'retrieval-evaluation-attempts':
        raise ValueError('Expected recorded retrieval attempts')
    drafts = recorded.get('drafts')
    packet_from_drafts(drafts)
    if digest(drafts) != recorded.get('draft_sha256'):
        raise ValueError('Draft provenance mismatch')
    original = {c['id']: c for c in drafts}
    attempts = recorded.get('attempts')
    if not isinstance(attempts, list):
        raise ValueError('Recorded attempts required')
    identifiers([a.get('id') for a in attempts], 'attempt IDs', True)
    if set(original) != {c['id'] for c in cases} or set(original) != {a['id'] for a in attempts}:
        raise ValueError('Cases and attempts must match exactly')
    by_id = {a['id']: a for a in attempts}
    unit, order_meaning = METHODS[method]
    projected, runs, skipped = [], [], []
    for case in cases:
        draft, attempt = original[case['id']], by_id[case['id']]
        if (case['question'] != draft['question'] or case.get('context') != draft['context']
                or not set(draft['group_ids']).issubset(case['group_ids'])
                or set(case['judgments']) != set(draft['judgments'])):
            raise ValueError('Reviewed cases changed their original question, source context or groups')
        if not case['label_source'].startswith('human:') or not case['label_source'][6:].strip():
            raise ValueError('Explicit human review required; selection/rule labels cannot score snapshots')
        if split != 'all' and case['split'] != split:
            continue
        allowed = identifiers(attempt['units'][unit], 'unit IDs')
        expected = {c['id'] for c in draft['context'] if c['kind'] == ('Post' if unit == 'posts' else 'Comment')}
        ranked_ids = attempt['methods'][method]
        identifiers(ranked_ids, 'ranked IDs')
        if allowed != expected or not set(ranked_ids).issubset(allowed):
            raise ValueError('Ranking/unit pool mismatch')
        if type(attempt['observed'][method]) is not bool:
            raise ValueError('Explicit observed stage flag required')
        if not attempt['observed'][method] or not allowed:
            skipped.append({'id': case['id'], 'reason': 'stage-not-observed' if allowed else 'empty-unit-pool'})
            continue
        projected.append(case | {'judgments': {i: case['judgments'][i] for i in sorted(allowed)}})
        runs.append({'id': case['id'], 'ranked_ids': ranked_ids})
    report = evaluate(projected, runs, k)
    return report | {'method': method, 'unit': unit, 'order_meaning': order_meaning, 'skipped': skipped,
                     'reviewed_cases_sha256': digest(cases), 'attempts_sha256': digest(recorded),
                     'execution_states': {a['id']: a['execution_state'] for a in attempts},
                     'limitation': 'Recall/nDCG within the trace-observed source pool only. Input order is not semantic relevance rank. '
                                   'No answer-quality, population coverage or calibrated confidence result. Human identity/agreement are not verified.'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    importer = commands.add_parser('import')
    importer.add_argument('exports', nargs='+', type=Path)
    importer.add_argument('--output-dir', required=True, type=Path)
    scorer = commands.add_parser('score')
    scorer.add_argument('--cases', required=True, type=Path)
    scorer.add_argument('--attempts', required=True, type=Path)
    scorer.add_argument('--method', required=True, choices=METHODS)
    scorer.add_argument('--output', required=True, type=Path)
    scorer.add_argument('--k', type=int, default=20)
    scorer.add_argument('--split', choices=('all', 'development', 'test'), default='all')
    args = parser.parse_args()
    try:
        if args.command == 'import':
            if any(p.stat().st_size > 10_000_000 for p in args.exports):
                raise ValueError('Snapshot exceeds 10 MB')
            cases, attempts = unpack([read(p) for p in args.exports])
            files = {'cases.draft.json': cases, 'attempts.json': attempts,
                     'manifest.json': {'schema_version': 1, 'draft_sha256': digest(cases),
                                       'export_sha256': [a['source_export_sha256'] for a in attempts['attempts']],
                                       'labeling_status': 'pending-human-review'}}
            if any((args.output_dir / name).exists() for name in files):
                raise ValueError('Use a new directory; never overwrite annotation work')
            for name, value in files.items():
                write(args.output_dir / name, value)
            print(f'Imported {len(cases)} pending source cases; prepare source-only forms for independent reviewers.')
        else:
            report = score(read(args.cases), read(args.attempts), args.method, args.k, args.split)
            if args.output.exists():
                raise ValueError('Never overwrite an existing evaluation report')
            write(args.output, report)
            print(f'{report["queries"]} scored / {len(report["skipped"])} skipped; bounded pool only, no AI calls.')
    except (ValueError, KeyError, TypeError, AttributeError, OSError) as error:
        parser.error(str(error))


if __name__ == '__main__':
    main()
