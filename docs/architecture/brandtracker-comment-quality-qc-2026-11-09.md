# Comment quality configuration release QC

## Verified behavior

- Admin quality group exposes ten half-step coefficients across scoring and diversity tabs. Existing draft, publish, history and rollback workflow uses SQL compare-and-swap and audit.
- Default scores and sampling arithmetic retain their baseline behavior. Custom weights propagate to graph, research and legacy extraction. Research reuse keys and trace methods follow the policy fingerprint.
- Preview compares submitted samples using published and candidate policies. Tests cover unknown engagement, missing/cyclic context, bounds, Admin revocation, conflicts, deterministic scores and zero business usage.
- Immutable scope snapshots survive concurrent policy changes. Concurrent publication has one winner. Rollback appends history.
- Two added regression cases failed before correction and passed afterward. They cover ranking identity in multi-post graph merging and preservation of extraction display mode in long pipeline identifiers.

## Results

- Full suite passed873 .NET/SQL tests,40 JavaScript tests and62 evaluation tests with zero skipped.
- Quality comparison browser checks passed for explicit requests, half-step payloads, escaped text, role labels, errors/retry, keyboard tabs, input retention and stale policy/route invalidation.
- Six light/dark and390/768/1440 combinations passed. Context-warning text meets4.5 contrast and narrow tab targets meet44px.
- Existing AI configuration browser tests and eleven-page Admin regression passed. The regression now checks that settings panels inherit zero sidebar margin.
- Actual Antigravity Gemini4Argon implemented Q01–Q04. Its source receipt and Codex integration notes are recorded in the design document.

## Local deployment

Docker local API is healthy with matching served assets. Real authenticated Admin smoke verified nine configuration groups, the quality fields, three configured-key status booleans and AI category tabs. The actual preview endpoint produced the expected before/after scores for supplied synthetic samples. UI preview was the only preview request initiated from that screen during smoke.

The deployed configuration editor shows the current published defaults at revision0. Production configuration was left at that baseline during QC. SQL counts before and after were identical at937 content rows,13 crawl runs,0 analysis runs,0 configuration revisions and0 usage rows. Preview made zero provider calls. The release uses the existing database schema.

Visual QC corrected inherited website-main margins, checkbox/radio alignment, compact grid sizing and context-status colors. Screenshots are available under artifacts/ui-check/quality-comparison and artifacts/ui-check/configuration-center.

## Scope and limitations

The preview uses supplied samples and reports changes in priority and selection. Ground-truth calibration and trained-model lifecycle remain subsequent work. Existing heuristic-unvalidated status is retained. Tests use fake AI transports and exercise CPU-only comparison.

GitNexus reports broad shared-code impact across assessment, configuration and reuse. Source verification accounts for their consumers. Common frontend act/paint names also produce associations to unrelated legacy closures. The staged gates were complete and their changed files matched this release. GraphObservations propagation and the settings-layout regression are small additions to the original file list required by compatibility checks.
