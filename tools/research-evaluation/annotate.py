"""Source-only human annotation: prepare an offline form and validate saved labels."""
import argparse
import copy
import json
from pathlib import Path

from paired import digest, identifiers, read, write
from quality import validate_cases


def packet_from_drafts(cases):
    if not isinstance(cases, list) or not cases:
        raise ValueError('Nonempty draft cases required')
    identifiers([c.get('id') for c in cases], 'case IDs', True)
    items = []
    for case in cases:
        if (not isinstance(case.get('question'), str) or not case['question'].strip()
                or case.get('answerable') is not None or case.get('required_aspects') != []
                or case.get('label_source') != 'pending' or case.get('slice') != 'pending'
                or case.get('split') not in ('development', 'test')):
            raise ValueError('Use original pending drafts, not reviewed cases')
        identifiers(case.get('group_ids'), 'conversation/copy groups', True)
        context = case.get('context')
        if not isinstance(context, list) or not context or any(not isinstance(c.get('text'), str) for c in context):
            raise ValueError('Original context text required')
        ids = identifiers([c.get('id') for c in context], 'context IDs', True)
        if (not isinstance(case.get('judgments'), dict) or set(case['judgments']) != ids
                or any(v is not None for v in case['judgments'].values())):
            raise ValueError('Every context must have a pending judgment')
        # Whitelist: never embed model answers, claims, labels or extra draft properties in the form.
        fields = ('id', 'text', 'parent_id', 'post_id', 'source', 'kind', 'score', 'likes', 'published_utc')
        items.append({'id': case['id'], 'question': case['question'], 'split': case['split'],
                      'group_ids': case['group_ids'], 'context': [{k: c[k] for k in fields if k in c} for c in context]})
    return {'schema_version': 1, 'draft_sha256': digest(cases), 'cases': items}


def blank_labels(packet):
    return {'schema_version': 1, 'kind': 'source-annotation', 'draft_sha256': packet['draft_sha256'],
            'reviewer': '', 'cases': {c['id']: {
                'answerable': None, 'required_aspects': [], 'slice': '', 'split': c['split'], 'notes': '',
                'judgments': {v['id']: None for v in c['context']}} for c in packet['cases']}}


def validate_labels(cases, labels):
    """Validate saved work, including pending labels; never treat pending as false/zero."""
    packet = packet_from_drafts(cases)
    expected = blank_labels(packet)
    if (not isinstance(labels, dict) or set(labels) != set(expected) or labels.get('schema_version') != 1
            or labels.get('kind') != expected['kind'] or labels.get('draft_sha256') != packet['draft_sha256']):
        raise ValueError('Labels belong to a different draft or schema')
    reviewer = labels.get('reviewer')
    if not isinstance(reviewer, str) or not 1 <= len(reviewer.strip()) <= 64 or any(ord(c) < 32 for c in reviewer):
        raise ValueError('Reviewer ID required (1–64 characters)')
    if not isinstance(labels.get('cases'), dict) or set(labels['cases']) != set(expected['cases']):
        raise ValueError('Missing or extra case labels')
    for case in cases:
        row = labels['cases'][case['id']]
        if not isinstance(row, dict) or set(row) != set(expected['cases'][case['id']]):
            raise ValueError('Unexpected annotation fields')
        if row['answerable'] is not None and type(row['answerable']) is not bool:
            raise ValueError('Answerability must be boolean or null')
        if (not isinstance(row['slice'], str) or len(row['slice']) > 120
                or not isinstance(row['notes'], str) or len(row['notes']) > 4000
                or row['split'] not in ('development', 'test')):
            raise ValueError('Invalid slice, notes or split')
        if not isinstance(row['judgments'], dict) or set(row['judgments']) != set(case['judgments']):
            raise ValueError('Missing or extra relevance judgments')
        if any(v is not None and (type(v) is not int or v not in (0, 1, 2, 3)) for v in row['judgments'].values()):
            raise ValueError('Relevance must be an integer 0–3 or null')
        identifiers(row['required_aspects'], 'required aspects')
        if any(a != a.strip() or len(a) > 500 for a in row['required_aspects']) or len(row['required_aspects']) > 30:
            raise ValueError('Use up to 30 trimmed aspects, each at most 500 characters')
    return packet


def finalize(cases, labels):
    validate_labels(cases, labels)
    reviewer = labels['reviewer']
    reviewed = copy.deepcopy(cases)
    for case in reviewed:
        row = labels['cases'][case['id']]
        if type(row['answerable']) is not bool:
            raise ValueError('Answerability is still pending')
        if not row['slice'].strip() or row['slice'].strip().lower() == 'pending':
            raise ValueError('Name the slice (1–120 characters)')
        for field in ('answerable', 'required_aspects', 'split', 'judgments'):
            case[field] = copy.deepcopy(row[field])
        case['slice'] = row['slice'].strip()
        case['label_source'] = 'human:' + reviewer.strip()  # Declared identity, not proof of independent review.
    validate_cases(reviewed)  # Includes pending grades, positive evidence, aspect consistency and split leakage.
    return reviewed, {'schema_version': 1, 'draft_sha256': digest(cases), 'labels_sha256': digest(labels),
                      'reviewed_sha256': digest(reviewed), 'reviewer': reviewer.strip(),
                      'notes': {key: row['notes'] for key, row in labels['cases'].items()},
                      'limitations': ['Declared human labels; no identity verification or adjudication.',
                                      'Review correctness and inter-reviewer agreement are not established by validation.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    for name in ('prepare', 'finalize'):
        cmd = sub.add_parser(name)
        cmd.add_argument('--cases', type=Path, required=True)
        cmd.add_argument('--output-dir', type=Path, required=True)
        if name == 'finalize':
            cmd.add_argument('--labels', type=Path, required=True)
    args = parser.parse_args()
    try:
        cases = read(args.cases)
        if args.command == 'prepare':
            packet = packet_from_drafts(cases)
            files = {'labels.blank.json': blank_labels(packet)}
            targets = [args.output_dir / 'annotate.html', args.output_dir / 'labels.blank.json']
        else:
            reviewed, audit = finalize(cases, read(args.labels))
            files = {'cases.reviewed.json': reviewed, 'annotation-audit.json': audit}
            targets = [args.output_dir / name for name in files]
        if any(p.exists() for p in targets):
            raise ValueError('Use a new output directory; never overwrite annotation work')
        for name, value in files.items():
            write(args.output_dir / name, value)
        if args.command == 'prepare':
            payload = json.dumps(packet, ensure_ascii=False, allow_nan=False).replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026')
            html = Path(__file__).with_name('source-annotation.html').read_text(encoding='utf-8')
            with targets[0].open('x', encoding='utf-8') as stream:
                stream.write(html.replace('/*ANNOTATION_PAYLOAD*/null', payload))
        print(f'{len(cases)} cases: {args.command} complete. No AI calls; labels are not an accuracy result.')
    except (ValueError, KeyError, TypeError, AttributeError, OSError) as error:
        parser.error(str(error))


if __name__ == '__main__':
    main()
