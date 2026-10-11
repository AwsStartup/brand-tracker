"""Split owner-exported snapshots into pending cases and recorded pairs, offline."""
import argparse
from pathlib import Path

from paired import claims_from_answer, digest, identifiers, read, write


def unpack(exports):
    cases, pairs = [], []
    for bundle in exports:
        if (bundle.get('schema_version') != 1 or bundle.get('kind') != 'topic-evaluation-export'
                or bundle.get('labeling_status') != 'pending-human-review'):
            raise ValueError('Expected an unlabelled topic evaluation export, schema 1')
        if len(bundle.get('cases', [])) != 1 or len(bundle.get('pairs', [])) != 1:
            raise ValueError('One case and pair per export required')
        case, pair = bundle['cases'][0], bundle['pairs'][0]
        identifiers([case.get('id')], 'case ID', True)
        if (case.get('answerable') is not None or case.get('required_aspects') != []
                or case.get('label_source') != 'pending' or case.get('slice') != 'pending'
                or case.get('split') != 'development'):
            raise ValueError('Import original pending labels; annotate the draft after import')
        identifiers(case.get('group_ids'), 'conversation groups', True)
        context = case.get('context')
        if not isinstance(context, list) or not context or any(not isinstance(c.get('text'), str) for c in context):
            raise ValueError('Original context text required')
        ids = identifiers([c.get('id') for c in context], 'context IDs', True)
        judgments = case.get('judgments')
        if not isinstance(judgments, dict) or set(judgments) != ids or any(v is not None for v in judgments.values()):
            raise ValueError('Every context needs a pending relevance judgment')
        if pair.get('id') != case['id'] or pair.get('provenance') != 'recorded-output' or pair.get('execution_status') != 'complete':
            raise ValueError('Expected a matching saved complete pair')
        sources, synthesis = pair.get('source_answers'), pair.get('synthesis')
        if not isinstance(sources, list) or not 2 <= len(sources) <= 5 or not isinstance(synthesis, dict):
            raise ValueError('Need 2–5 sources and a synthesis snapshot')
        source_ids = identifiers([a.get('id') for a in sources], 'source IDs', True)
        identifiers([(a.get('cache') or {}).get('sourceId') or a['id'] for a in sources], 'canonical source IDs', True)
        basis = synthesis.get('topicSynthesis') or {}
        if identifiers(basis.get('answerIds'), 'synthesis source IDs', True) != source_ids or not basis.get('fingerprint'):
            raise ValueError('Source provenance mismatch')
        if not case.get('question') or synthesis.get('plan', {}).get('scope', {}).get('q') != case['question']:
            raise ValueError('Question must match the saved synthesis scope')
        for answer in [*sources, synthesis]:
            section = claims_from_answer(answer)
            if any(c['contentId'] not in ids for claim in section['claims'] for c in claim['citations']):
                raise ValueError('Citation missing original context')
        cases.append(case)
        pairs.append(pair)
    identifiers([c['id'] for c in cases], 'case IDs', True)
    return cases, pairs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('exports', nargs='+', type=Path)
    parser.add_argument('--output-dir', type=Path, required=True)
    args = parser.parse_args()
    try:
        if any(p.stat().st_size > 2_000_000 for p in args.exports):
            raise ValueError('Export exceeds the 2 MB limit')
        bundles = [read(p) for p in args.exports]
        cases, pairs = unpack(bundles)
        files = {'cases.draft.json': cases, 'pairs.json': pairs,
                 'manifest.json': {'schema_version': 1, 'export_sha256': [digest(b) for b in bundles],
                                   'labeling_status': 'pending-human-review'}}
        if any((args.output_dir / name).exists() for name in files):
            raise ValueError('Use a new directory; never overwrite annotation work')
        for name, value in files.items():
            write(args.output_dir / name, value)
        print(f'Imported {len(cases)} pending cases. Label the drafts before paired.py prepare; no AI calls.')
    except (ValueError, KeyError, TypeError, AttributeError, OSError) as error:
        parser.error(str(error))


if __name__ == '__main__':
    main()
