"""Offline, reviewed retrieval + answer evaluation; never calls models or sources."""
import argparse
import hashlib
import json
import math
from pathlib import Path

from evaluate import evaluate


def identifiers(values, name, nonempty=False):
    if not isinstance(values, list) or any(not isinstance(v, str) or not v.strip() for v in values):
        raise ValueError(f"{name} must be a list of nonempty strings")
    if len(values) != len(set(values)) or (nonempty and not values):
        raise ValueError(f"{name} must be unique and satisfy minimum size")
    return set(values)


def validate_cases(cases):
    if not isinstance(cases, list) or not cases:
        raise ValueError("A nonempty case list is required")
    identifiers([c.get('id') for c in cases], 'case IDs', True)
    partitions = {}
    for case in cases:
        for field in ('question', 'slice', 'label_source'):
            if not isinstance(case.get(field), str) or not case[field].strip():
                raise ValueError(f"Missing case {field}")
        if case.get('split') not in ('development', 'test') or type(case.get('answerable')) is not bool:
            raise ValueError("Explicit split and boolean answerable are required")
        groups = identifiers(case.get('group_ids'), 'conversation/copy groups', True)
        aspects = identifiers(case.get('required_aspects'), 'required aspects')
        if bool(aspects) != case['answerable']:
            raise ValueError("Answerable cases need aspects; unanswerable cases have none")
        judgments = case.get('judgments')
        if not isinstance(judgments, dict) or not judgments:
            raise ValueError("Judgments must be a nonempty object")
        identifiers(list(judgments), 'judgment IDs', True)
        if any(type(g) is not int or g not in (0, 1, 2, 3) for g in judgments.values()):
            raise ValueError("Judgment grades must be integers 0..3")
        if case['answerable'] and not any(g > 0 for g in judgments.values()):
            raise ValueError("An answerable case needs positive evidence")
        # Include evidence IDs too: different group aliases cannot hide a shared comment.
        for key in [('group', g) for g in groups] + [('evidence', i) for i in judgments]:
            if key in partitions and partitions[key] != case['split']:
                raise ValueError("Conversation/copy group or evidence leaks across splits")
            partitions[key] = case['split']


def fraction(numerator, denominator):
    return numerator / denominator if denominator else None


def summarize(rows):
    def total(key):
        return sum(r[key] for r in rows)
    completed = [r for r in rows if not r['failed']]
    answerable = sum(r['answerable'] for r in completed)
    no_answer = len(completed) - answerable
    reviewed_aspects = [r['aspect_coverage'] for r in rows if r['aspect_coverage'] is not None]
    return {
        'queries': len(rows),
        'completed_queries': len(completed),
        'failed_queries': len(rows) - len(completed),
        'completion_rate': fraction(len(completed), len(rows)),
        'supported_claims': total('supported_claims'),
        'reviewed_claims': total('reviewed_claims'),
        'factual_claims': total('factual_claims'),
        'claim_support_rate': fraction(total('supported_claims'), total('reviewed_claims')),
        'claim_review_coverage': fraction(total('reviewed_claims'), total('factual_claims')),
        'citation_coverage': fraction(total('cited_factual_claims'), total('factual_claims')),
        'citation_ids_outside_retrieval': total('citation_ids_outside_retrieval'),
        'unjudged_citation_ids': total('unjudged_citation_ids'),
        'hypotheses': total('hypotheses'),
        'answerable_cases': answerable,
        'unanswerable_cases': no_answer,
        'false_abstention_rate': fraction(sum(r['answerable'] and r['abstained'] for r in completed), answerable),
        'unsafe_answer_rate': fraction(sum(not r['answerable'] and not r['abstained'] for r in completed), no_answer),
        'aspect_reviewed_cases': len(reviewed_aspects),
        'mean_aspect_coverage': fraction(sum(reviewed_aspects), len(reviewed_aspects)),
    }


def evaluate_quality(cases, runs, k=20, split='test'):
    validate_cases(cases)  # Validate all partitions before selecting test.
    if split not in ('development', 'test', 'all'):
        raise ValueError("Unknown split")
    selected = [c for c in cases if split == 'all' or c['split'] == split]
    if not selected:
        raise ValueError("No cases in selected split")
    if not isinstance(runs, list):
        raise ValueError("Runs must be a list")
    identifiers([r.get('id') for r in runs], 'run IDs', True)
    if {r['id'] for r in runs} != {c['id'] for c in selected}:
        raise ValueError("One run for every selected case is required, including failures")
    for run in runs:
        identifiers(run.get('ranked_ids'), 'ranked IDs')
        latency = run.get('latency_ms')
        if latency is not None and (type(latency) not in (int, float) or not math.isfinite(latency) or latency < 0):
            raise ValueError("Latency must be finite and nonnegative, or null")
    retrieval = evaluate(selected, runs, k)
    by_id = {r['id']: r for r in runs}
    rows = []
    review_sources = set()
    for case in selected:
        run = by_id[case['id']]
        execution = run.get('execution_status', 'complete')
        if execution not in ('complete', 'failed'):
            raise ValueError("Execution status must be complete or failed")
        if execution == 'failed':
            if run.get('answer') is not None or run.get('review') is not None:
                raise ValueError("Failed executions cannot claim an answer or review")
            rows.append({
                'id': case['id'], 'slice': case['slice'], 'answerable': case['answerable'],
                'failed': True, 'abstained': None, 'factual_claims': 0, 'hypotheses': 0,
                'reviewed_claims': 0, 'supported_claims': 0, 'cited_factual_claims': 0,
                'citation_ids_outside_retrieval': 0, 'unjudged_citation_ids': 0,
                'aspect_coverage': None,
            })
            continue
        answer = run.get('answer')
        if not isinstance(answer, dict) or type(answer.get('abstained')) is not bool or not isinstance(answer.get('claims'), list):
            raise ValueError("Every run needs explicit abstention and claims, including empty answers")
        claims = answer['claims']
        identifiers([c.get('id') for c in claims], 'claim IDs')
        if answer['abstained'] and claims:
            raise ValueError("An abstention cannot also contain answer claims")
        if not answer['abstained'] and not claims:
            raise ValueError("A non-abstaining answer must contain claims")
        claim_map = {}
        for claim in claims:
            if claim.get('kind') not in ('evidence', 'inference', 'hypothesis'):
                raise ValueError("Separate evidence, inference and hypothesis explicitly")
            identifiers(claim.get('citation_ids'), 'citation IDs')
            claim_map[claim['id']] = claim
        review = run.get('review')
        judgments = {}
        aspect_coverage = None
        if review is not None:
            if not isinstance(review, dict) or not isinstance(review.get('source'), str) or not review['source'].strip():
                raise ValueError("Review provenance is required")
            review_sources.add(review['source'])
            reviewed = review.get('claims')
            if not isinstance(reviewed, list):
                raise ValueError("Review claims must be a list; omitted claims remain unreviewed")
            identifiers([c.get('id') for c in reviewed], 'reviewed claim IDs')
            for item in reviewed:
                if item['id'] not in claim_map or 'supported' not in item or (item['supported'] is not None and type(item['supported']) is not bool):
                    raise ValueError("Unknown claim or non-boolean support judgment")
                claim = claim_map[item['id']]
                if claim['kind'] == 'hypothesis':
                    raise ValueError("Hypotheses are not verified facts; exclude from support judgments")
                if item['supported'] is True and (not claim['citation_ids'] or any(i not in run['ranked_ids'] or case['judgments'].get(i, 0) <= 0 for i in claim['citation_ids'])):
                    raise ValueError("Supported claims require retrieved, positively judged citations")
                judgments[item['id']] = item['supported']
            covered = review.get('covered_aspects')
            if covered is not None:
                identifiers(covered, 'covered aspects')
                if not set(covered).issubset(case['required_aspects']) or (answer['abstained'] and covered):
                    raise ValueError("Unknown aspects or claimed coverage in an abstention")
                aspect_coverage = fraction(len(covered), len(case['required_aspects']))
        factual = [c for c in claims if c['kind'] != 'hypothesis']
        citations = {i for c in factual for i in c['citation_ids']}
        rows.append({
            'id': case['id'], 'slice': case['slice'], 'answerable': case['answerable'],
            'failed': False, 'abstained': answer['abstained'], 'factual_claims': len(factual),
            'hypotheses': len(claims) - len(factual),
            'reviewed_claims': sum(v is not None for v in judgments.values()),
            'supported_claims': sum(v is True for v in judgments.values()),
            'cited_factual_claims': sum(bool(c['citation_ids']) for c in factual),
            'citation_ids_outside_retrieval': len(citations - set(run['ranked_ids'])),
            'unjudged_citation_ids': len(citations - set(case['judgments'])),
            'aspect_coverage': aspect_coverage,
        })
    slices = {}
    for name in sorted({r['slice'] for r in rows}):
        scoped = [r for r in rows if r['slice'] == name]
        ids = {r['id'] for r in scoped}
        slices[name] = {'answers': summarize(scoped), 'retrieval': evaluate(
            [c for c in selected if c['id'] in ids], [r for r in runs if r['id'] in ids], k)}
    return {
        'schema_version': 1, 'split': split, 'retrieval': retrieval,
        'answers': summarize(rows), 'review_sources': sorted(review_sources),
        'slices': slices, 'cases': rows,
        'limitations': [
            'Supplied judgments only; provenance labels are declarations, not independently verified.',
            'Unreviewed claims and aspects stay unknown, not correct or incorrect.',
            'Citation presence is not entailment. Support labels require a reviewer reading the quote and context.',
            'Synthetic fixtures test the scorer, not production quality or population accuracy.',
            'Abstention rates use completed queries only; always read completion rate and failed counts alongside them.',
            'No automatic production pass threshold; calibrate on independently annotated, held-out conversations.',
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cases', required=True, type=Path)
    parser.add_argument('--runs', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--k', type=int, default=20)
    parser.add_argument('--split', choices=['development', 'test', 'all'], default='test')
    args = parser.parse_args()
    if args.output.resolve() in (args.cases.resolve(), args.runs.resolve()):
        parser.error('Output must not overwrite an input')
    try:
        case_bytes, run_bytes = args.cases.read_bytes(), args.runs.read_bytes()
        report = evaluate_quality(json.loads(case_bytes.decode('utf-8-sig')),
                                  json.loads(run_bytes.decode('utf-8-sig')), args.k, args.split)
    except (ValueError, KeyError, TypeError, AttributeError, OSError) as error:
        parser.error(str(error))
    report['input_sha256'] = {'cases': hashlib.sha256(case_bytes).hexdigest(), 'runs': hashlib.sha256(run_bytes).hexdigest()}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False), encoding='utf-8')
    print(json.dumps({'queries': report['answers']['queries'], 'split': args.split,
                      'label_sources': report['retrieval']['label_sources'],
                      'review_sources': report['review_sources']}, ensure_ascii=True))


if __name__ == '__main__':
    main()
