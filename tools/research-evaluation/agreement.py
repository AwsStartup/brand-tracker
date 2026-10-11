"""Compare two source annotation files offline; no inferred gold labels or model calls."""
import argparse
from collections import Counter
import json
from pathlib import Path
import unicodedata

from annotate import validate_labels, finalize
from paired import digest, read, write
from quality import fraction


def comparison(left, right):
    return {'left': left, 'right': right,
            'state': 'pending' if left is None or right is None else 'agreed' if left == right else 'disagreed'}


def summarize(values, grades):
    total = len(values)
    paired = [v for v in values if v['state'] != 'pending']
    matrix = [[sum(v['left'] == a and v['right'] == b for v in paired) for b in grades] for a in grades]
    return {'total': total, 'paired': len(paired), 'pending': total - len(paired),
            'agreed': sum(v['state'] == 'agreed' for v in paired),
            'disagreed': sum(v['state'] == 'disagreed' for v in paired),
            'paired_coverage': fraction(len(paired), total),
            'exact_agreement': fraction(sum(v['state'] == 'agreed' for v in paired), len(paired)),
            'grade_order': grades, 'matrix': matrix}


def aspects(row):
    # An empty aspect list is a deliberate answer only for a case labelled unanswerable.
    if row['answerable'] is None or (row['answerable'] is True and not row['required_aspects']):
        return None
    return sorted(row['required_aspects'])


def split_conflicts(cases, labels):
    groups = {}
    for case in cases:
        split = labels['cases'][case['id']]['split']
        for kind, ids in [('group', case['group_ids']), ('content', case['judgments'])]:
            for identity in ids:
                groups.setdefault((kind, identity), []).append((case['id'], split))
    return [{'kind': kind, 'id': identity, 'cases': sorted({c for c, _ in entries})}
            for (kind, identity), entries in sorted(groups.items()) if len({s for _, s in entries}) > 1]


def compare(cases, left, right):
    validate_labels(cases, left)
    validate_labels(cases, right)
    identity = lambda s: unicodedata.normalize('NFKC', s).strip().casefold()
    if identity(left['reviewer']) == identity(right['reviewer']):
        raise ValueError('Two distinct reviewer IDs are required')
    rows = []
    for case in cases:
        a, b = left['cases'][case['id']], right['cases'][case['id']]
        fields = {'answerable': comparison(a['answerable'], b['answerable']),
                  'required_aspects': comparison(aspects(a), aspects(b)),
                  'slice': comparison(a['slice'].strip() if a['slice'].strip().lower() not in ('', 'pending') else None,
                                      b['slice'].strip() if b['slice'].strip().lower() not in ('', 'pending') else None),
                  'split': comparison(a['split'], b['split'])}
        judgments = {key: comparison(a['judgments'][key], b['judgments'][key]) for key in case['judgments']}
        issues = {}
        for role, label in [('left', left), ('right', right)]:
            try:
                # Global leakage is reported separately; a case can agree yet still be invalid.
                one = {**label, 'draft_sha256': digest([case]), 'cases': {case['id']: label['cases'][case['id']]}}
                finalize([case], one)
            except ValueError as error:
                issues[role] = str(error)
        states = Counter(v['state'] for v in [*fields.values(), *judgments.values()])
        rows.append({'id': case['id'], 'fields': fields, 'judgments': judgments,
                     'counts': {state: states[state] for state in ('agreed', 'disagreed', 'pending')},
                     'completion_issues': issues})
    return {'schema_version': 1, 'kind': 'source-annotation-agreement', 'draft_sha256': digest(cases),
            'label_hashes': {'left': digest(left), 'right': digest(right)},
            'reviewers': {'left': left['reviewer'].strip(), 'right': right['reviewer'].strip()},
            'summary': {'cases': len(rows),
                'answerability': summarize([r['fields']['answerable'] for r in rows], [False, True]),
                'relevance': summarize([v for r in rows for v in r['judgments'].values()], [0, 1, 2, 3]),
                'cases_with_disagreement': sum(r['counts']['disagreed'] > 0 for r in rows),
                'cases_with_pending': sum(r['counts']['pending'] > 0 for r in rows),
                'cases_with_completion_issues': sum(bool(r['completion_issues']) for r in rows)},
            'split_conflicts': {'left': split_conflicts(cases, left), 'right': split_conflicts(cases, right)},
            'cases': rows,
            'limitations': ['Agreement is not correctness; distinct IDs do not establish independent human review.',
                'Exact agreement uses only jointly labelled items; read it together with paired coverage.',
                'Aspects compare exact text sets, not semantic equivalence. Split is configuration, not a quality label.',
                'No automatic adjudication, consensus label export, production threshold or accuracy estimate.',
                'Reports omit source text and notes but contain IDs and aspect labels; keep them private.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('cases', 'left', 'right', 'output-dir'):
        parser.add_argument('--' + name, type=Path, required=True)
    args = parser.parse_args()
    try:
        cases, left, right = read(args.cases), read(args.left), read(args.right)
        report = compare(cases, left, right)
        packet = validate_labels(cases, left)
        # Context lives only in the private inspection HTML, never the compact JSON report.
        payload = json.dumps({'packet': packet, 'report': report}, ensure_ascii=False, allow_nan=False).replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026')
        html = Path(__file__).with_name('source-agreement.html').read_text(encoding='utf-8').replace('/*AGREEMENT_PAYLOAD*/null', payload)
        if any((args.output_dir / name).exists() for name in ('agreement.json', 'agreement.html')):
            raise ValueError('Use a new output directory; never overwrite review work')
        write(args.output_dir / 'agreement.json', report)
        with (args.output_dir / 'agreement.html').open('x', encoding='utf-8') as stream:
            stream.write(html)
        print(json.dumps(report['summary']))
    except (ValueError, KeyError, TypeError, AttributeError, OSError) as error:
        parser.error(str(error))


if __name__ == '__main__':
    main()
