---
name: apple-enterprise-design
description: >-
  Template-First Metronic/Twenty Reuse + Apple Human Interface Guidelines (Clarity,
  Deference, Depth, Optical Typography, Tonal Surface Layering, Inclusive Color,
  Dark Mode, Entering Data, 44px Hit Targets, Honest AI) + Enterprise SaaS Design
  Systems (AWS Cloudscape, Microsoft Azure Fluent 2, Figma UI3, Salesforce SLDS 2 /
  Attio / Linear CRM) on BrandTracker's Metronic Demo 10 shell. Read before creating,
  styling, refactoring, or reviewing any BrandTracker UI page, widget, modal, table, or form.
---

# Template-First Metronic/Twenty + Apple HIG & Enterprise SaaS Design Skill

Use this skill whenever designing, implementing, refactoring, or auditing UI screens, widgets, forms, tables, dashboards, empty states, or dialogs in BrandTracker.

---

## 0. Mandatory Pre-Implementation Gate: Strict Dual-Template Separation & Template-First Asset Reuse

> **IRON RULE 1 — TWO SEPARATE TEMPLATES FOR WEB PRODUCT vs. ADMIN PORTAL (NEVER MIX):**
> - **Web Product (Customer Workspace & Public Pages: `/`, `/landing`, `/sign-in`, `/sign-up`, `/pricing`, `/dashboard`, `/brands`, `/crm`, `/research`, `/collect`, `/collected`, `/conversations`, `/explore`, `/problems`, `/graph`, `/account`, `/sources`, `/audiences`)** exclusively uses **`template-dashboard/demo10/dist/*`** (**Metronic v8.2.0 Bootstrap 5 HTML Demo 10** + `/assets/*` + Twenty CRM patterns).
> - **Admin Portal (`/admin`, `/#admin`, `/admin/*` — all Admin routes & future Admin edits)** exclusively uses **`template-dashboard/Metronic v9.5.0/Metronic v9.5.0/metronic-tailwind-html-demos/dist/html/demo10/*`** (**Metronic v9.5.0 Tailwind CSS v4 HTML Demo 10** + `/admin-v95/*` assets + `frontend/admin/src/*` compiled via `node frontend/admin/build.mjs` to `/admin/*`).
> - **Zero Cross-Contamination:** Web Product and Admin templates are completely independent and non-shared. Never import Web Product v8 Bootstrap chrome into `/admin`, and never leak Admin v9.5 styles into Web Product pages.

> **IRON RULE 2 — NEVER IMPROVISE RAW "AI-LOOKING" UI FROM SCRATCH:**
> Hand-built plain-text `<div>` boxes without template reference look generic, disjointed, and AI-generated. **Before adding or changing ANY UI element**, you MUST search the target surface's assigned template directory and reuse an authentic widget/component pattern together with its icon/SVG visual anchor.

### Step-by-Step Lookup Protocol Before Writing Any UI Code
1. **For Web Product Tasks — Search Metronic v8.2.0 Demo 10 HTML Catalog (`175` Indexed Widgets + `193` Pages):**
   - Query `tools/design/metronic/widgets.json` (`M001`–`M175`) by family (`card`, `statistics`, `list`, `mixed`, `chart`, `table`, `feed`, `engage`, `social`).
   - Inspect exact HTML/classes in `template-dashboard/demo10/dist/`:
     - `widgets/lists.html`, `widgets/statistics.html`, `widgets/mixed.html`, `widgets/charts.html`, `widgets/tables.html`, `widgets/feeds.html`
     - `apps/projects/project.html`, `apps/projects/list.html`, `apps/projects/targets.html`, `apps/projects/settings.html`
     - `pages/user-profile/overview.html`, `account/overview.html`, `dashboards/*.html`
   - Twenty-inspired native CRM patterns in `docs/design/brandtracker-crm-design-research-2026-11-07.vi.md` & `frontend/public/crm-workspace.js`.
2. **For Admin Portal Tasks (`/admin/*`) — Search Metronic v9.5.0 Tailwind HTML Demo 10 (`74` Pages):**
   - Inspect exact HTML/Tailwind v4/`kt-*` classes in `template-dashboard/Metronic v9.5.0/Metronic v9.5.0/metronic-tailwind-html-demos/dist/html/demo10/`:
     - **App Shell & Overview:** `index.html` (`#13141c` `bg-mono` outer frame, fixed `270px` dark `#sidebar` with `#sidebar_header`, `#sidebar_menu`, `#sidebar_footer`, inset `lg:rounded-l-xl bg-background border border-input` main panel, `#toolbar`, Highlights `kt-card`, Teams `kt-table`, `<footer class="footer">`).
     - **Enterprise Settings & System Config / CMS:** `account/home/settings-enterprise.html`, `account/home/settings-sidebar.html`, `account/api-keys.html`, `account/integrations.html` (`upgrade-bg` callout banner with `50px` Hexagon SVG icon badge, `kt-card`, `kt-card-header`, `kt-card-table`, `kt-switch`, `kt-tabs-line`).
     - **Plans, Billing & Orders:** `account/billing/plans.html`, `account/billing/enterprise.html`, `account/billing/history.html`.
     - **Customers, Audit & Logs:** `account/members/team-members-datatable.html`, `network/user-table/saas-users.html`, `account/security/security-log.html`.
   - Also reuse React UI primitives in `frontend/admin/metronic/*` (`template-dashboard/metronic-tailwind-react-demos/typescript/vite/src/*`), and ALWAYS rebuild `/admin/*` via `node frontend/admin/build.mjs` after editing `frontend/admin/`.
3. **Attach Visual Icon / SVG / Illustration Anchors from Existing Assets (Never Plain-Text-Only Widgets):**
   - **Web Product Headers / KPI Tiles / List Items:** Pair titles with Metronic v8 soft-tinted `.symbol` chips (`bg-light-*` + `ki-duotone`), `/assets/media/svg/social-logos/*.svg`, `/assets/media/svg/brand-logos/*.svg`, or `/assets/media/svg/illustrations/easy/*.svg` (`1.svg`..`9.svg`). *(Inside `.bt-source-health`, use `ki-duotone` / CSS monogram chips rather than `<img>` to preserve `source-health-ui.cjs`.)*
   - **Admin Portal Headers / Callouts / KPI Tiles / Tables:** Pair titles and cards with Metronic v9.5 `50px` Hexagon SVG icon badges (`viewBox="0 0 44 48"`), soft-tinted `size-9 rounded-lg` `ki-filled` icon chips (`/admin-v95/keenicons/styles.bundle.css`), `upgrade-bg` (`/admin-v95/media/images/bg-5*.png`), or `/admin-v95/media/illustrations/*.svg`. *(Inside `#admin-users`, use CSS monogram avatars with `0` `<img>` elements to preserve `admin-workspace-ui.cjs`.)*
   - **Technical Field Explanations (Sparse):** On Web Product, reuse `ki-duotone ki-information-5 text-gray-500 fs-6` + `data-bs-toggle="popover"`, **only** on genuinely technical/quota/format-constrained fields.

---

## 1. Cross-Industry Benchmark Principles

BrandTracker synthesizes five proven design traditions onto the **Metronic Demo 10** HTML/CSS foundation:

1. **Apple Human Interface Guidelines (`Clarity, Deference, Depth`):**
   - **Optical Typography (`typography.md`):** Tighten display tracking (`-0.022em` on Page Titles, `-0.014em` on Card Headers) and establish hierarchy primarily through **weight + luminance contrast** (`800` / `700` / `600` / `400`) rather than oversized, space-wasting headers. Never use thin/light weights (`< 400`) on UI text.
   - **Tonal Surface Layering (`color.md` & `dark-mode.md`):** Separate containers from the viewport via intentional background shade steps (Cool Neutral Canvas -> Crisp White/Elevated Card -> Soft Inner Well) rather than heavy drop shadows or nested gray borders. Never simulate macOS window chrome or apply translucent glass blur over dense data tables.
   - **Inclusive Accessibility (`accessibility.md`):** Maintain WCAG AA contrast (`>= 4.5:1` for normal text, `>= 3.0:1` for `>= 24px` or `>= 19px Bold`) across both Light and Dark modes; enforce `>= 44x44px` hit targets on mobile (`<= 640px`); preserve keyboard focus (`:focus-visible`) and respect `prefers-reduced-motion: reduce`.
   - **Frictionless Forms (`entering-data.md`):** Use short, scannable keyword labels (`"Thương hiệu"`, `"Vấn đề"`, `"Chu kỳ"`), smart defaults, and 1-click preset template pickers (`Mẫu sẵn`) so new users never face blank-form friction.
   - **Transparent Generative AI (`generative-ai.md`):** Visually separate verbatim public quotes (`blockquote` with `3px` primary left border + source link) from AI synthesis, counter-evidence, and proposed validation steps. Never present AI hypotheses as verified facts.

2. **AWS Cloudscape & Microsoft Azure Fluent 2 (`Operational Console Clarity`):**
   - **Explicit Container Anatomy:** Every functional widget (`Card` / `Section`) must have a clear **Header Band** (leading `.symbol` icon badge + bold title + scoped right-hand utility actions/counters) separated cleanly from its **Body**.
   - **4px / 8px Spacing Grid & Tabular Numerals:** Use multiples of `4px` (`8 / 12 / 16 / 20 / 24px`) and enforce `font-variant-numeric: tabular-nums` on all KPIs, counters, prices, and timestamps.
   - **Honest Operational States:** Distinctly render `Empty` (illustration + CTA), `Zero` (`0` matching current filter), `Partial` (saved count vs. reported count + quota/source reason), and `409 Conflict` (preserve user draft).

3. **Figma UI3, Linear, Attio & Salesforce SLDS 2 (`Spatial Density & Zero Border Soup`):**
   - **Above-the-Fold Viewport (`1440x1000`):** Arrange multi-column grids, sticky action/summary rails, compact inline controls, and bounded inner scroll containers (`max-height` + `overflow-y: auto`) so core workflows require zero unnecessary vertical page scrolling while horizontal space exists.
   - **Zero Border Soup (Max 2 Border Levels):** Only Level-1 Cards on the Canvas carry a structural `1px` border. Inner groups inside a card use whitespace, `1px dashed` dividers, or subtle `#F6F8FC` (`#151724` Dark) wells—never 3–4 nested bordered boxes.
   - **Non-Crushing Inspectors:** Below `1520px`, stack or slide-over detail inspectors so multi-column DataGrids never clip horizontally.

---

## 2. Three-Layer Tonal Surface Tokens (No White-on-White Washout)

| Layer | Role | Light Token | Dark Token | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Level 0 — Canvas** | `--bt-d10-canvas` | `#F4F6FA` | `#12131D` | App viewport background behind sidebar and cards |
| **Level 1 — Surface** | `--bt-d10-surface` | `#FFFFFF` | `#1B1D2B` | Functional widgets, cards, DataGrids, floating sidebar |
| **Level 1H — Card Header** | `--bt-d10-card-head` | `#F8FAFD` | `#212436` | Subtle structural header band of workhorse widgets |
| **Level 2 — Subtle Well** | `--bt-d10-subtle` | `#F6F8FC` | `#151724` | Inner sub-blocks, platform items, table headers, secondary buttons |
| **Border (Crisp 1px)** | `--bt-d10-border` | `#DCE3EE` | `#2C3047` | Clean Level-1 container boundary |

---

## 3. Five-Tier Typographic Scale & Heading Highlight Rules

> **Hard Invariant:** A container or widget heading must **always** have greater size, weight, and visual prominence than the field labels and body text inside it, and should be anchored by a Metronic `.symbol` icon badge.

| Tier | Role | Size & Weight | Tracking & Line-Height | Color & Visual Treatment |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1** | **Page Title (`H1`)** | `24px` · `800` (ExtraBold) | `-0.022em` · `1.22` | `--bt-d10-text` (`#071437` / `#F8FAFC`). Single H1 per screen (`#kt_toolbar` or Admin header). |
| **Tier 2** | **Primary Focal / Macro Section (`H2`)** | `17px–18px` · `800` | `-0.016em` · `1.30` | `--bt-d10-text` paired with Metronic `.symbol-35px`/`.symbol-40px` icon chip. |
| **Tier 3** | **Functional Widget / Card Title (`H2`/`H3`)** | `15.5px–16px` · `700` (Bold) | `-0.014em` · `1.35` | `--bt-d10-text` on tinted Card Header (`#F8FAFD` / `#212436`) + `1px` bottom border + leading `.symbol` icon chip + right utility action/badge. |
| **Tier 4** | **Sub-block Header / Input Keyword Label** | Sub-head `13.5px–14px` · `600`<br>Field label `12.5px–13px` · `600` | `-0.008em` · `1.40` | `--bt-d10-text-secondary` (`#1E293B` / `#E2E8F0`). Short keyword labels (`1–3` words), subordinate to Tier 3. |
| **Tier 5** | **Body Copy, Table Cells & Metadata** | Body `13.5px–14px` · `400`<br>Meta/TH `12px` · `600` | `0` (`+0.03em` on uppercase TH) | Body `#334155` / `#CBD5E1`; Meta `--bt-d10-muted` (`#475569` / `#B4BCD0`, WCAG AA `>= 4.5:1`). Floor `>= 12px` (`>= 11px` strict audit floor). |

---

## 4. Three-Tier Functional Widget Hierarchy (Per Route)

1. **Tier A — Silent Primary Focal Zone (Exactly 1 per route):**
   - Signature blue-tinted surface (`linear-gradient(180deg, #EAF3FF 0%, #F5F9FF 58%, #FFFFFF 100%)` Light / `linear-gradient(180deg, #162B4D 0%, #19243B 60%, #1B1D2B 100%)` Dark), `2px solid #2563EB` (`#3B82F6` Dark) border, soft blue elevation, `.symbol` icon + Tier-2 `17px` ExtraBold title, and primary solid CTA. **Never place self-referential meta-labels** (`"VÙNG CHÍNH"`, `"CHỨC NĂNG CHÍNH"`).
2. **Tier B — Workhorse Functional Widgets:**
   - Authentic Metronic card (`#FFFFFF` / `#1B1D2B`) on `#F4F6FA` canvas, tinted header band, leading `.symbol` `ki-duotone` icon badge, and bounded inner scroll (`max-height` + `overflow-y: auto`).
3. **Tier C — Secondary Utilities, Scope Strips & Modals:**
   - Compact `border-dashed` KPI/scope pills, segmented `#workspace-context-nav` pill bar, `<dialog>` modals for secondary tools/templates, and sparse native `ki-information-5` popovers only on technical fields.

---

## 5. Anti-Duplication & Inline Same-Page Result Rules (Mandatory UX Architecture)

1. **Single Canonical Control — Zero Duplicate Forms or Stacked Widgets:**
   - **One Field = One Input:** Never place a "Quick Preset / Model Catalog" card above a second form that displays the exact same fields (model ID, region, dimensions, IAM/API key mode) again. Integrate catalog presets directly into the canonical `<select>` field (with an inline custom-ID input only when `"Tùy chỉnh..."` is selected), and hide provider-specific inputs whenever a different provider is active.
   - **One Management Module = One Route:** Never mount the same operational panel across two Admin routes (keep Crawl API & Cookie Session Vault exclusively on `/admin/collection`, Payment Gateways exclusively on `/admin/plans`, and Recovery Operations scoped to the `recovery` tab instead of stacked beneath unrelated CMS/AI settings).
   - **Non-Overlapping Dashboard Telemetry:** Never repeat the same revenue, subscription, or readiness indicators across 2–3 stacked bands on `/admin` Overview.

2. **Inline Same-Page Action-to-Result Execution — Zero Separate "Results" Pages:**
   - When a user triggers an analysis (`/explore`), manual platform collection (`/collect`), or thread insight (`#thread`), display real-time progress and the completed findings/evidence **directly inline on that same page** without navigating away to a separate "Results" route.
   - Do not add `"Kết quả phân tích"` (`/problems`) or `"Kết quả thu thập"` (`/collected`) as separate sidebar links or sub-tabs. Maintain `/problems` and `/collected` solely as backward-compatible route aliases resolving onto `/explore` and `/collect` with their inline output containers visible.

---

## 6. Pre-Completion Verification Checklist

1. Confirm every new/updated widget reuses an authentic Metronic Demo 10 or Twenty pattern and has an appropriate `.symbol` `ki-duotone` icon or `/assets/media/svg/*` visual anchor (no plain-text-only boxes).
2. Confirm zero duplicate forms/widgets exist for the same setting or metric, and confirm all form-triggered analyses/collections render results inline on the originating page.
3. Check above-the-fold layout at `1440x1000` (Light & Dark) and mobile `390x844` (`>= 44px` hit targets, zero horizontal scroll).
4. Run `node frontend/tests/enterprise-pages-ui.cjs` plus route-specific E2E suites.
