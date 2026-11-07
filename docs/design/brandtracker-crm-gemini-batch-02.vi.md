# Gemini batch 02 — native CRM workspace

Implementer: Gemini 3.8 Flash High. Reviewer/integration: Codex. Complete ALL8 tasks in one batch, then stop for QC. Implement code, not a plan. Keep BrandTracker vanilla JS/CSS; do not install React/Twenty core.

## Read first

- docs/architecture/brandtracker-crm-api.v1.md — exact backend contract (Codex implements in parallel).
- frontend/public/enterprise-tokens.css and frontend/public/index.html (read only), ui.js (read only) and app.js API helper.
- Twenty skill reference (read): /tmp/brandtracker-twenty-stable-20261107/packages/twenty-agent-skills/references/design/front-component-ui.md and icon dictionary in packages/twenty-ui/src/icon/icon-dictionary.md. Apply principles/tokens/compact CRM presentation; its React/Twenty imports are NOT applicable to this vanilla app. Do NOT copy AGPL twenty-front.

## Ownership / safety

ONLY create frontend/public/crm-workspace.js and frontend/public/crm-workspace.css. Codex owns section/nav/scripts/CSS links in index.html and all existing source files. Do not edit any existing file, backend, tests, docs or config. Do not read .env/.secrets/appsettings.Local.json/provider sessions/artifacts. Do not commit/reset/stage. No external AI/network/provider calls. Existing repo dirty changes are other work and must remain. No fake backend, fake metrics or hardcoded business records. UI works with real contract above; empty state on no data.

## Product and design thesis

Professional issue-focused CRM for brand reputation operators: each case connects a brand, concrete issue, actions, source references, outcome and audit trail. Vietnamese first. Familiar Twenty-like table/board/detail inspector, with Apple foundations for readable text, focus, no color-only status, responsive real workflows. Web app: don't mimic native titlebars or add decorative glass.

Use existing --bt-* tokens. Canvas/panel/secondary/line/accent-text/accent-contrast roles; normal text contrast≥4.5. Body14px, controls13–14px, meta12px, headings20–24px. Radius6–8, neutral quiet surfaces, no oversized hero/gradient/glowing KPI. Main action blue, labels text plus status symbol. Desktop table/detail split, compact full-width detail. Touch targets44 on small screens; visible focus; reduced motion. Scope all CSS under #crm-workspace or .crm-dialog (native dialog); do not alter html/body/legacy buttons/graph styles. Never fix overflow by hiding body.

## 8 tasks — implement entire batch before responding

1. CRM-01: workspace header “CRM thương hiệu”, “Hồ sơ và xử lý vấn đề”, small account scope label “Hồ sơ của tôi”; refresh/new brand/new case actions; actual summary values from API, labels clarify all owned records and dates. No fake company selector or team invitations.
2. CRM-02: filter/search toolbar brand/stage/priority/sort, server-side search debounce, pagination/range; table/board toggle. Requests stale-safe; show saving/errors inline and retry; avoid duplicate submits.
3. CRM-03: semantic table (caption, th scope, named open-case buttons), brand, title, stage, priority, dueDate, progress. Board4 stages same page items, accessible stage-change menu/select or buttons; no drag-only interaction and no claiming unloaded cases displayed. Persist change through PUT revision contract.
4. CRM-04: brand directory as a reachable local tab/view with list/cards real brands; create/edit brand dialog (kind/name/website/description). Brand details open related cases using server filter. No hidden fake contacts/revenue. Creating a brand makes it available in case form.
5. CRM-05: create/edit case native <dialog> form, brand selection, title/description/stage/priority/dueDate and resolution when Resolved. User-friendly server validation and409 recovery preserves input; no destructive confirm needed for reversible edits. Cancel/Escape, sensible focus and return focus.
6. CRM-06: record details inspector/panel with properties + accessible tabs “Tổng quan”, “Hành động”, “Bằng chứng”, “Hoạt động”. Render strings using textContent, no unsanitized innerHTML. Each action create/edit/done persists via API; case resolution blocked by pending actions with explanation; clear result field. Shareable ?crmCase query link, closing/Back behavior useful. Long names/URLs wrap, no clipping.
7. CRM-07: add/edit evidence with safe http(s) URLs, title/note, label “Nguồn do bạn cung cấp” (not AI-verified). Timeline from real ActivityView and note composer persisted via notes PUT; actorName/date readable, system kinds translated. No external calls or invented timestamps. All mutations reload detail and list/summary; maintain selected case/filter.
8. CRM-08: loading/empty/error/auth unavailable/saving/409 states; mobile390/768/desktop1440, light/dark; no body overflow; keyboard tabs/dialogs, focus-visible, avoid color-only statuses; network race safety and leaving route. Expose no secrets/local credentials. At completion run node --check frontend/public/crm-workspace.js and npm --prefix frontend test once. Codex does full SQL/browser QC later.

## Integration interface

IIFE module listens window `brandtracker:page` (`event.detail.name==='crm'`); root #crm-workspace. Listen event after module registers and initial root visibility. API helper `api(path,method,body)` includes CSRF but errors only Error(message); show409 messaging based on server text, offer refresh preserving draft. Request cancellation can use generation tokens; never render stale fetch after route/account changes. NO monkeypatch global showPage/api or existing functions. Define window.BrandTrackerCrm only if useful as a small mount/reload API, avoid leaking state. LocalStorage only for view preferences, no record persistence.

Report files, 8-task checklist, contract questions/blockers; stop after whole batch. Do not claim backend/SSO/AWS complete.
