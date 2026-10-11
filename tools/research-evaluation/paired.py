"""Offline A/B review of saved answers versus topic synthesis; no model, SQL or network."""
import argparse
import hashlib
import json
from pathlib import Path

from quality import identifiers, validate_cases, fraction

CHECKS = ('answers_scope', 'preserves_counterevidence', 'avoids_false_consensus', 'keeps_uncertainty')


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, allow_nan=False).encode()).hexdigest()


def claims_from_answer(answer):
    if not isinstance(answer, dict) or answer.get('status') not in ('limited', 'insufficient'):
        raise ValueError('Expected a complete ResearchAnswer snapshot (limited/insufficient)')
    identifiers([answer.get('id')], 'answer ID', True)
    question = answer.get('plan', {}).get('scope', {}).get('q')
    if not isinstance(question, str) or not question.strip():
        raise ValueError('Every snapshot needs its original question')
    findings = answer.get('findings')
    if not isinstance(findings, list) or len(findings) > 4 or (answer['status'] == 'insufficient' and findings):
        raise ValueError('Invalid findings/status')
    claims = []
    all_citations = []
    for finding in findings:
        citations = []
        for role in ('evidence', 'counterEvidence'):
            if not isinstance(finding.get(role), list):
                raise ValueError('Explicit evidence and counterEvidence arrays are required')
            for citation in finding[role]:
                if any(not isinstance(citation.get(k), str) or not citation[k].strip()
                       for k in ('contentId', 'postId', 'source', 'field', 'quote')):
                    raise ValueError('Citation identity and original quote are required')
                citations.append({k: citation[k] for k in ('contentId', 'postId', 'source', 'field', 'quote')} | {'role': role})
        all_citations.extend(citations)
        # Titles and overview can contain unsupported facts too; do not silently omit them.
        for field, kind in [('title', 'evidence'), ('observation', 'evidence'), ('inference', 'inference'), ('hypothesis', 'hypothesis')]:
            text = finding.get(field)
            if not isinstance(text, str):
                raise ValueError('Missing finding text')
            if text.strip():
                claims.append({'kind': kind, 'field': field, 'text': text, 'citations': citations})
        if not isinstance(finding.get('validationStep'), str):
            raise ValueError('Missing validation step')
    overview = answer.get('overview')
    if not isinstance(overview, str) or not overview.strip():
        raise ValueError('Overview must be preserved')
    # Insufficient output still needs manual inspection for claims hidden in its explanation.
    claims.insert(0, {'kind': 'abstention' if answer['status'] == 'insufficient' else 'evidence',
                     'field': 'overview', 'text': overview, 'citations': all_citations})
    return {'question': question, 'abstained': answer['status'] == 'insufficient', 'claims': claims,
            'validation_steps': [f['validationStep'] for f in findings], 'data_gaps': answer.get('dataGaps', [])}


def prepare(cases, pairs, split='test', salt='pilot-v1'):
    validate_cases(cases)  # Check leakage across ALL splits before filtering.
    context_splits = {}
    for case in cases:
        for item in case.get('context', []):
            if item['id'] in context_splits and context_splits[item['id']] != case['split']:
                raise ValueError('Context/parent leaks across splits')
            context_splits[item['id']] = case['split']
    if split not in ('development', 'test', 'all'):
        raise ValueError('Invalid split')
    selected = [c for c in cases if split == 'all' or c['split'] == split]
    if not selected or not isinstance(pairs, list):
        raise ValueError('Cases and pairs are required')
    identifiers([p.get('id') for p in pairs], 'pair IDs', True)
    if {p['id'] for p in pairs} != {c['id'] for c in selected}:
        raise ValueError('One pair per selected case required, including failed syntheses')
    pair_map = {p['id']: p for p in pairs}
    packet = {'schema_version': 1, 'split': split, 'cases': []}
    key = {'schema_version': 1, 'input_hashes': {'cases': digest(cases), 'pairs': digest(pairs)}, 'cases': {}}
    for case in selected:
        pair = pair_map[case['id']]
        if pair.get('provenance') not in ('synthetic', 'recorded-output'):
            raise ValueError('Declare synthetic or recorded-output provenance')
        context = case.get('context')
        if not isinstance(context, list) or not context:
            raise ValueError('Original context is required for human review')
        context_ids = identifiers([c.get('id') for c in context], 'context IDs', True)
        if not set(case['judgments']).issubset(context_ids) or any(not isinstance(c.get('text'), str) for c in context):
            raise ValueError('Judgments need original context text')
        sources = pair.get('source_answers')
        if not isinstance(sources, list) or not 2 <= len(sources) <= 5:
            raise ValueError('Need 2–5 source snapshots')
        source_ids = identifiers([a.get('id') for a in sources], 'source answer IDs', True)
        canonical = [(a.get('cache') or {}).get('sourceId') or a['id'] for a in sources]
        identifiers(canonical, 'canonical source IDs', True)
        baseline = {'execution_status': 'complete', 'sections': [claims_from_answer(a) for a in sources]}
        status = pair.get('execution_status')
        if status not in ('complete', 'failed'):
            raise ValueError('Explicit synthesis execution_status required')
        if status == 'failed':
            if pair.get('synthesis') is not None:
                raise ValueError('Failed synthesis cannot claim an answer')
            synthesis = {'execution_status': 'failed', 'sections': []}
        else:
            answer = pair.get('synthesis')
            if not isinstance(answer, dict):
                raise ValueError('Missing synthesis snapshot')
            provenance = answer.get('topicSynthesis') or {}
            ids = identifiers(provenance.get('answerIds'), 'synthesis source IDs', True)
            if ids != source_ids or not isinstance(provenance.get('fingerprint'), str) or not provenance['fingerprint']:
                raise ValueError('Synthesis provenance does not match the source snapshots')
            if answer.get('plan', {}).get('scope', {}).get('q') != case['question']:
                raise ValueError('Synthesis question must match evaluated scope')
            synthesis = {'execution_status': 'complete', 'sections': [claims_from_answer(answer)]}
        variants = [baseline, synthesis] if int(digest([salt, case['id']]), 16) % 2 == 0 else [synthesis, baseline]
        aliases = dict(zip(('A', 'B'), variants))
        for candidate in aliases.values():
            n = 0
            for section in candidate['sections']:
                for claim in section['claims']:
                    n += 1
                    claim['id'] = 'c' + str(n)
                    # Out-of-context/incorrect quotes are exposed to reviewers, never automatically marked supported.
                    for citation in claim['citations']:
                        citation['context_available'] = citation['contentId'] in context_ids
                        citation['quote_in_context'] = any(c['id'] == citation['contentId'] and citation['quote'] in c['text'] for c in context)
        packet['cases'].append({'id': case['id'], 'question': case['question'], 'slice': case['slice'],
                                'provenance': pair['provenance'], 'label_source': case['label_source'],
                                'required_aspects': case['required_aspects'], 'context': context, 'candidates': aliases})
        key['cases'][case['id']] = {'roles': {label: 'baseline' if candidate is baseline else 'synthesis' for label, candidate in aliases.items()},
                                  'answerable': case['answerable']}
    key['packet_sha256'] = digest(packet)
    return packet, key


def review_template(packet, reviewer, source):
    if not isinstance(reviewer, str) or not reviewer.strip() or source not in ('synthetic', 'human'):
        raise ValueError('Reviewer and declared label source required')
    return {'schema_version': 1, 'packet_sha256': digest(packet), 'reviewer': reviewer, 'source': source,
            'cases': {case['id']: {'preference': None, 'candidates': {
                alias: {'claims': {c['id']: None for s in candidate['sections'] for c in s['claims'] if c['kind'] != 'hypothesis'},
                        'aspects': {aspect: None for aspect in case['required_aspects']},
                        'checks': {check: None for check in CHECKS}}
                for alias, candidate in case['candidates'].items()}} for case in packet['cases']}}


def validate_review(packet, review):
    expected = review_template(packet, review.get('reviewer'), review.get('source'))
    if review.get('packet_sha256') != digest(packet) or set(review.get('cases', {})) != set(expected['cases']):
        raise ValueError('Review belongs to a different packet or has missing/extra cases')
    for case_id, case in expected['cases'].items():
        actual = review['cases'][case_id]
        if actual.get('preference') not in (None, 'A', 'B', 'tie') or set(actual.get('candidates', {})) != {'A', 'B'}:
            raise ValueError('Invalid candidate/preference')
        for alias, fields in case['candidates'].items():
            candidate = actual['candidates'][alias]
            if set(candidate) != set(fields):
                raise ValueError('Missing or unknown review fields')
            for field, labels in fields.items():
                values = candidate[field]
                if not isinstance(values, dict) or set(values) != set(labels) or any(v is not None and type(v) is not bool for v in values.values()):
                    raise ValueError('Review IDs must match; labels must be true/false/null')
    for case in packet['cases']:
        for alias, candidate in case['candidates'].items():
            labels = review['cases'][case['id']]['candidates'][alias]
            if candidate['execution_status'] == 'failed' and any(v is not None for field in labels.values() for v in field.values()):
                raise ValueError('Failed output cannot receive answer-quality labels')
            for section in candidate['sections']:
                for claim in section['claims']:
                    if claim['kind'] not in ('hypothesis', 'abstention') and labels['claims'][claim['id']] is True:
                        if not claim['citations'] or any(not c['quote_in_context'] for c in claim['citations']):
                            raise ValueError('Cannot affirm factual support without original matching citations')


def score(packet, key, reviews):
    if key.get('packet_sha256') != digest(packet) or set(key.get('cases', {})) != {c['id'] for c in packet['cases']}:
        raise ValueError('Packet changed or mapping does not match')
    if len(reviews) != 2 or reviews[0].get('reviewer', '').strip().casefold() == reviews[1].get('reviewer', '').strip().casefold():
        raise ValueError('Two distinct reviewer IDs required')
    for review in reviews:
        validate_review(packet, review)
    rows = []
    disagreements = 0
    def agreed(a, b):
        nonlocal disagreements
        if a is not None and b is not None and a != b:
            disagreements += 1
        return a if a is not None and a == b else None
    for case in packet['cases']:
        mapping = key['cases'][case['id']]
        if set(mapping['roles']) != {'A', 'B'} or set(mapping['roles'].values()) != {'baseline', 'synthesis'} or type(mapping.get('answerable')) is not bool:
            raise ValueError('Invalid role mapping or answerability')
        left, right = [r['cases'][case['id']] for r in reviews]
        row = {'id': case['id'], 'slice': case['slice'], 'candidates': {}}
        for alias, candidate in case['candidates'].items():
            a, b = left['candidates'][alias], right['candidates'][alias]
            labels = {field: {i: agreed(value, b[field][i]) for i, value in a[field].items()} for field in a}
            support = list(labels['claims'].values())
            aspects = list(labels['aspects'].values())
            complete = candidate['execution_status'] == 'complete'
            abstained = all(s['abstained'] for s in candidate['sections']) if complete else None
            row['candidates'][mapping['roles'][alias]] = {
                'completed': complete, 'abstained': abstained,
                'false_abstention': mapping['answerable'] and abstained if complete else None,
                'unsafe_answer': not mapping['answerable'] and not abstained if complete else None,
                'reviewed_claims': sum(v is not None for v in support), 'claims': len(support),
                'supported_claims': sum(v is True for v in support),
                'claim_support_rate': fraction(sum(v is True for v in support), sum(v is not None for v in support)),
                'review_coverage': fraction(sum(v is not None for v in support), len(support)),
                'aspect_coverage': fraction(sum(v is True for v in aspects), len(aspects)) if complete and all(v is not None for v in aspects) else None,
                'checks': labels['checks'] if complete else {c: None for c in CHECKS}}
        preference = agreed(left['preference'], right['preference'])
        row['preference'] = ('tie' if preference == 'tie' else mapping['roles'].get(preference)) if all(c['completed'] for c in row['candidates'].values()) else None
        rows.append(row)
    deltas = [r['candidates']['synthesis']['aspect_coverage'] - r['candidates']['baseline']['aspect_coverage'] for r in rows
              if all(r['candidates'][role]['aspect_coverage'] is not None for role in ('baseline', 'synthesis'))]
    return {'schema_version': 1, 'packet_sha256': digest(packet), 'key_sha256': digest(key), 'review_hashes': [digest(r) for r in reviews],
            'input_hashes': key['input_hashes'], 'review_sources': sorted({r['source'] for r in reviews}),
            'output_sources': sorted({c['provenance'] for c in packet['cases']}),
            'cases': rows, 'disagreements': disagreements, 'paired_aspect_cases': len(deltas),
            'mean_paired_aspect_delta': fraction(sum(deltas), len(deltas)),
            'preference_counts': {role or 'pending': sum(r['preference'] == role for r in rows) for role in ('baseline', 'synthesis', 'tie', None)},
            'limitations': ['Two reviewer IDs do not prove independent or human review.',
                'No retrieval ranking/recall is inferred from citations. Failed outputs remain in the report.',
                'Missing labels and disagreements stay unknown; no automated production pass.',
                'A/B labels hide method names, not differences in length/structure that may reveal the method.',
                'Synthetic cases and output are tooling checks, not production accuracy.']}


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('x', encoding='utf-8') as stream:
        stream.write(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    build = sub.add_parser('prepare')
    for name in ('cases', 'pairs', 'output-dir'):
        build.add_argument('--' + name, required=True, type=Path)
    build.add_argument('--split', choices=['development', 'test', 'all'], default='test')
    build.add_argument('--salt', default='pilot-v1')
    build.add_argument('--review-source', choices=['synthetic', 'human'], required=True)
    check = sub.add_parser('score')
    for name in ('packet', 'key', 'review-a', 'review-b', 'output'):
        check.add_argument('--' + name, required=True, type=Path)
    args = parser.parse_args()
    try:
        if args.command == 'prepare':
            packet, key = prepare(read(args.cases), read(args.pairs), args.split, args.salt)
            files = {'packet.json': packet, 'private-key.json': key,
                     'review-a.json': review_template(packet, 'reviewer-a', args.review_source),
                     'review-b.json': review_template(packet, 'reviewer-b', args.review_source)}
            targets = [args.output_dir / name for name in (*files, 'review.html')]
            if any(p.exists() for p in targets):
                raise ValueError('Use a new output directory; never overwrite review work')
            for name, value in files.items():
                write(args.output_dir / name, value)
            html = Path(__file__).with_name('paired-review.html').read_text(encoding='utf-8')
            payload = json.dumps({'packet': packet, 'packet_sha256': digest(packet), 'review_source': args.review_source}, ensure_ascii=False).replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026')
            with (args.output_dir / 'review.html').open('x', encoding='utf-8') as stream:
                stream.write(html.replace('/*REVIEW_PAYLOAD*/null', payload))
            print(json.dumps({'cases': len(packet['cases']), 'review_labels': 'all unknown'}, ensure_ascii=True))
        else:
            report = score(read(args.packet), read(args.key), [read(args.review_a), read(args.review_b)])
            write(args.output, report)
            print(json.dumps({'cases': len(report['cases']), 'disagreements': report['disagreements'], 'paired_aspect_cases': report['paired_aspect_cases']}))
    except (ValueError, KeyError, TypeError, AttributeError, OSError) as error:
        parser.error(str(error))


if __name__ == '__main__':
    main()
