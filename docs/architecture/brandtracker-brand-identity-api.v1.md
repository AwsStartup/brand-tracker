# Brand identity profile v1 — KW-01–05 contract

Implement on BrandTracker native. KW-06 now adds optional saved-profile execution through [live collection snapshots](brandtracker-brand-collection-api.v1.md); the preview endpoints here remain non-executable and do not start jobs. One profile per owned CRM BrandId. All endpoints require enabled accounts, valid cookie/security stamp; Admin has no ownership bypass. POST/PUT require CSRF. Reads/previews have no-store and never fetch URLs, invoke AI, crawl, bill or change profile state.

## Definition

```json
{
  "canonicalName": "Amazon Web Services",
  "canonicalRequiresContext": false,
  "reviewStatus": "Draft",
  "aliases": [{"value":"AWS","kind":"Alias","requiresContext":true,"status":"Candidate"}],
  "contextTerms": ["cloud", "EC2"],
  "exclusions": ["American Welding Society"],
  "domains": ["aws.amazon.com"]
}
```

Canonical name1–120; aliases max40, each1–120; kind Alias/Product/Handle/Hashtag; status Candidate/Approved. Context/exclusions max30 each,1–80 characters; domains max20 exact DNS hosts (subdomains included), no scheme/path/port/credentials/IP. Text trims/collapses whitespace, preserves original spelling; matching uses independent normalized Unicode/token representation. Lists normalize/dedupe deterministically. Null lists/elements, controls, invalid enum/hostname and oversized payloads →400. A term with≤3 letters/digits always requires context. Product terms always require context; approved candidate status is explicit. Profile reviewStatus Draft/Approved. Domain trust is operator-supplied, not externally verified.

## HTTP

Root `/api/crm/brands/{id:guid}/identity`:

- GET root → `{brandId,brandName,definition,revision,createdUtc,updatedUtc,reviewedUtc}`. Owned brand without profile returns revision0, Draft definition using brand name and empty lists; no write on GET.
- PUT root `{definition,revision}` → same view. Revision0 creates, existing exact normalized replay returns current revision even after a lost acknowledgement. Changed data requires current revision; stale→409, preserves client draft. Every effective write appends an immutable SQL version with complete definition snapshot and hash. No delete API. Profile revision is independent of brand metadata revision.
- GET root + `/history` → last50 `{revision,reviewStatus,createdUtc,actorName}` newest first. Audit snapshots remain server-side for later run snapshots; this is profile history, not CRM case activity.
- POST root + `/preview` `{text,url?,parentText?,parentUrl?,draft?,expectedRevision?}` → `{brandId,profileRevision,draftPreview,decision,warnings}`. text/parentText≤12000, URL≤2048, no URL fetch. draft omitted uses saved/default definition. expectedRevision mismatch→409. decision `{status,reasons:[{code,message}],matches:[{kind,value,origin}],contextMatches,exclusionMatches,multipleTargets,inherited}`; status Related/Ambiguous/Unrelated. Reason/evidence is deterministic, no percentage confidence or sentiment inference.
- POST root + `/queries` `{draft?,expectedRevision?,platforms?,maxQueriesPerPlatform?,sorts?,timeRanges?}` → `{brandId,profileRevision,reviewStatus,planVersion,executable:false,queries,warnings,omittedSeeds}`. Default Facebook/TikTok/YouTube,6 queries/platform; max10. Only existing NativeSearchSpec platform/sort/time capabilities accepted. Each query `{platform,query,origin,sort,timeRange,sourceEnabled,setup}`. Independent neutral seeds, candidate aliases omitted; context-required terms combine with bounded context terms, never blindly append canonical name. This is preview only; saved-profile single-query execution is documented separately for KW-06; multi-query dedupe/observations remain KW-07 onward. No start/execute button.

404 for another owner's brand on every route, including preview/history/queries; disabled/expired user unauthorized. Body owner/userId is never used. JSON input is validated after ownership lookup; ordinary HTTP binding failures still400. Two tables only: current profile and version history, composite owner FKs to CRM brand/profile, unique profile revision, UTC timestamps and concurrency token. Serializable transaction uses existing `crm-owner:<id>` application-lock namespace to coordinate with brand mutations.

## Matching boundaries

URL strings are excluded from phrase matching and evaluated by parsed DNS host, including URLs present in supplied text. Lookalike suffixes do not match. Full phrase/token boundary, Vietnamese accent normalization and đ/d are supported; substrings/fuzzy names do not auto-match. Approved strong names or trusted domains can be Related. Context-required name without context or candidate alias →Ambiguous. Exclusions alone →Unrelated; exclusions do not delete a post that also names the target. Multiple target signals (exclusions or names of other owned brands) flag the post; generic reply may inherit only one unambiguous parent target. Explicit reply target takes priority. Parent scope is a supplied one-level sample, not a claim that arbitrary ancestry is resolved. Negation, irony, quotation and customer identity are outside this identity matcher.

UI integration: Codex adds one Nhận diện action per brand card calling `window.BrandTrackerIdentity.open({id,name})`; Gemini owns new `brand-identity.js/css`, loaded last. A scoped dialog has Hồ sơ / Kiểm tra / Truy vấn / Lịch sử tabs. No new primary navigation, brand store or URL route. Draft is in memory only, cleared on actor change. Static `brand-identity-seeds.json` supplies three optional templates; applying a template edits a draft only, its aliases are Candidate and profile Draft until reviewed. Never silently create SQL records for real brands.
