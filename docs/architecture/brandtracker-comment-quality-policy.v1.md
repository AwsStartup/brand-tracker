# BrandTracker comment quality policy v1

## Runtime behavior

The quality policy controls six scoring coefficients and four selection coefficients. Scores support evidence selection. The assessment status remains `heuristic-unvalidated` and has no probability interpretation.

| Setting | Default | Range |
|---|---|---|
| specificityWeight |10|0–30|
| experienceWeight |10|0–30|
| reasoningWeight |10|0–30|
| actionabilityWeight |7.5|0–30|
| contextWeight |10|0–30|
| engagementWeight |5|0–10|
| seedBonus |8|0–30|
| duplicatePenalty |65|0–100|
| branchPenalty |12|0–30|
| authorPenalty |8|0–30|

All values are finite numbers in steps of0.5. The server requires exactly these ten keys and serializes them canonically. Defaults preserve the preceding score and sampling arithmetic.

Scoring weights apply to the existing language features. Selection weights apply to relevance seeds, repeated text, conversation branches and authors. Existing context preservation, role reservations, uncertain contributions and empty-text exclusion remain enforced by the selection algorithm. Missing metrics or authors retain their recorded status. Human-reviewed evidence continues to use the explicitly selected anchors.

## Configuration lifecycle

The `quality` group in GET `/api/admin/system-config` is editable. Existing `/api/admin/system-config/quality/{validate,draft,publish,rollback}` commands provide strict normalization, active Admin verification, revision compare-and-swap, append-only history and audit.

`QualityPolicies` reads the SQL published pointer and revision together and captures an immutable policy within the operation scope. Graph generation, automatic research, reviewed assessment metadata and legacy extraction receive this scope policy. Publishing affects new scopes. Existing reports retain the policy used to score them for subsequent diversity selection.

Policy fingerprints cover ordered numeric coefficients and a policy schema identifier. Default policies retain the existing method name. Custom policies append the fingerprint to the algorithm method. Reports expose `policyHash`, assessments expose the effective method, research traces carry the method, and multi-post graphs preserve their component ranking identity. Mixed graph methods are reported as `mixed-policies`.

Research reuse keys and legacy pipeline identities include the effective method. Large legacy identities preserve the extraction-mode prefix and hash the complete configuration to fit the existing200-character SQL column. Embedding-space identity is independent of quality weights.

## Supplied-sample preview

POST `/api/admin/quality-policy/preview` accepts the following document.

```json
{
  "expectedRevision": 0,
  "values": {
    "specificityWeight": 10,
    "experienceWeight": 10,
    "reasoningWeight": 10,
    "actionabilityWeight": 7.5,
    "contextWeight": 10,
    "engagementWeight": 5,
    "seedBonus": 8,
    "duplicatePenalty": 65,
    "branchPenalty": 12,
    "authorPenalty": 8
  },
  "title": "Sample brand discussion",
  "samples": [
    {"id": "c1", "text": "Sample feedback", "parentId": "post", "likes": null, "author": null}
  ],
  "limit": 10
}
```

The active Admin and antiforgery checks apply. A stale expected revision returns409. Preview evaluates the published policy and submitted candidate with the same supplied data and returns priority, rank, selection state, role hints, context completeness, counts and both fingerprints. It performs CPU scoring without saving the samples or invoking a provider.

Input bounds are1–100 samples,1–2000 characters per comment,50000 total comment characters, title1–300 characters, unique sample IDs up to80 characters, author up to160 characters and selection limit1–50. `post` is reserved for the parent post. Missing or cyclic parent context is disclosed by the scorer. Optional exact likes use the existing engagement representation, supporting values larger than a32-bit source score.

The UI accepts one comment per line, assigns temporary IDs and records interaction/author as unknown. It preserves the sample when moving between scoring and comparison tabs. Editing the policy or sample invalidates the prior result. Leaving settings or changing account disposes the sample buffer. The optional illustration is explicitly synthetic and loads only after a button click.

## Evaluation boundary

Preview measures how priorities and the selected sample change. Calibration against labelled production data, editable feature dictionaries and trained-model lifecycle remain subsequent roadmap work. This release provides versioned operational controls and reproducible comparison for the current heuristic engine.
