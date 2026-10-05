---
name: ProblemRadar
colors:
  surface: '#faf8ff'
  surface-dim: '#d2d9f4'
  surface-bright: '#faf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f3ff'
  surface-container: '#eaedff'
  surface-container-high: '#e2e7ff'
  surface-container-highest: '#dae2fd'
  on-surface: '#131b2e'
  on-surface-variant: '#434655'
  inverse-surface: '#283044'
  inverse-on-surface: '#eef0ff'
  outline: '#737686'
  outline-variant: '#c3c6d7'
  surface-tint: '#0053db'
  primary: '#004ac6'
  on-primary: '#ffffff'
  primary-container: '#2563eb'
  on-primary-container: '#eeefff'
  inverse-primary: '#b4c5ff'
  secondary: '#4b41e1'
  on-secondary: '#ffffff'
  secondary-container: '#645efb'
  on-secondary-container: '#fffbff'
  tertiary: '#005e6e'
  on-tertiary: '#ffffff'
  tertiary-container: '#00788c'
  on-tertiary-container: '#d7f6ff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dbe1ff'
  primary-fixed-dim: '#b4c5ff'
  on-primary-fixed: '#00174b'
  on-primary-fixed-variant: '#003ea8'
  secondary-fixed: '#e2dfff'
  secondary-fixed-dim: '#c3c0ff'
  on-secondary-fixed: '#0f0069'
  on-secondary-fixed-variant: '#3323cc'
  tertiary-fixed: '#acedff'
  tertiary-fixed-dim: '#4cd7f6'
  on-tertiary-fixed: '#001f26'
  on-tertiary-fixed-variant: '#004e5c'
  background: '#faf8ff'
  on-background: '#131b2e'
  surface-variant: '#dae2fd'
  canvas-base: '#FAFAFC'
  surface-glass: rgba(255, 255, 255, 0.78)
  border-subtle: '#E2E8F0'
  border-focus: '#93C5FD'
  accent-violet: '#8B5CF6'
  trend-growth: '#10B981'
  status-warning: '#F59E0B'
  severity-crimson: '#EF4444'
  severity-subtle: '#FEF2F2'
  citation-surface: '#F1F5F9'
typography:
  display-hero:
    fontFamily: Geist
    fontSize: 56px
    fontWeight: '600'
    lineHeight: 64px
    letterSpacing: -0.03em
  display-hero-mobile:
    fontFamily: Geist
    fontSize: 36px
    fontWeight: '600'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Geist
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Geist
    fontSize: 26px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Geist
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: Geist
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 26px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 22px
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-caps:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.06em
  citation-mono:
    fontFamily: Geist
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  gutter-mobile: 1rem
  margin: 2rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

This design system establishes an AI-powered problem discovery engine that fuses Apple's optical refinement and spatial discipline with the instant utility of search-first productivity interfaces. The interface operates as an ambient analytical radar: calm, surgically precise, and effortlessly digestible.

The brand targets founders, product strategists, and researchers requiring actionable market pain points distilled from unstructured web data. The visual style merges **Minimalist Modernism** with subtle **Translucent Glassmorphism**:
- Crisp, intentional negative space framing high-density data.
- Polished, micro-detailed affordances with hairline borders (1px) and optical corner curves.
- Grounded clarity where visual noise is suppressed in favor of citation links, confidence scores, and semantic problem hierarchies.
- Full typographic and visual balance across Latin and Vietnamese diacritics without layout displacement.

## Colors

The color palette centers on a crisp, luminous base with targeted chromatic focal points.

- **Canvas & Surfaces:** `#FAFAFC` provides a warm, glare-free optical ground. Layered surfaces utilize semi-translucent whites (`rgba(255, 255, 255, 0.78)`) atop fine `#E2E8F0` structural outlines.
- **Primary & Secondary Hierarchy:** Electric Blue (`#2563EB`) acts as the active driver for primary actions, query highlights, and search controls. Deep Indigo (`#4F46E5`) handles analytical deep-links and secondary metrics.
- **Semantic Highlights:** Soft Cyan (`#06B6D4`) and Subtle Violet (`#8B5CF6`) indicate AI synthesis status, semantic clusters, and citation badges.
- **Data Status Tokens:**
  - `trend-growth` (`#10B981`): High-confidence validation, market growth vectors, positive trend signals.
  - `status-warning` (`#F59E0B`): Ambiguous evidence, velocity plateaus, emerging signals needing verification.
  - `severity-crimson` (`#EF4444`): High-friction customer pain points, critical churn vectors, active system blockers.
- **Text & Contrast:** Neutral deep charcoal (`#0F172A`) ensures WCAG AAA readability against light surfaces, shifting down to `#475569` for secondary metadata and `#94A3B8` for tertiary timestamps and citations.

## Typography

The typography couples **Geist** for crisp, engineering-grade headlines and quantitative signals with **Inter** for readable narrative paragraphs, citations, and metadata. Both fonts feature comprehensive support for Vietnamese diacritics, ensuring tone marks (dấu hỏi, ngã, nặng) render without vertical clip or baselines shifting.

- **Headlines (Geist):** Tight negative tracking (-0.01em to -0.03em) yields an intentional, editorial, Apple-like precision on desktop and mobile viewports.
- **Body & Citations (Inter):** Generous line heights (1.5x to 1.6x) ensure long-form analytical summaries, user verbatim quotes, and cited sources maintain effortless scannability.
- **Metric & Citation Tokens:** `citation-mono` and `label-caps` standardize confidence ratios (e.g., `94.2% Severity Index`, `Ref [4]`) with tabular alignment across discovery feeds.

## Layout & Spacing

ProblemRadar uses a 12-column responsive fluid grid with strict content max-width constraints (1280px for dashboards, 768px for the central search experience and deep dive summaries).

- **Breakpoints:**
  - **Desktop (≥1024px):** 12 columns, 24px gutters, 32px outer canvas margins. Multi-column intelligence feeds: Filter drawer (3 cols) + Primary Problem Feed (6 cols) + AI Source Inspector (3 cols).
  - **Tablet (768px - 1023px):** 8 columns, 20px gutters, 24px outer margins. Collapsible side-panel transitioning to overlay drawers.
  - **Mobile (<768px):** 4 columns, 16px gutters, 16px outer margins. Unified vertical stack; priority on command bar and direct problem cards.
- **Spacing Rhythm:** Based on an 8px base grid, using `space-xs` (4px) for badge internals, `space-sm` (8px) for related icon-text pairings, `space-md` (16px) for card body padding, `space-lg` (24px) for intra-card section splits, and `space-xl` (40px) for layout module separation.

## Elevation & Depth

Depth is established via low-opacity translucency, hairline boundaries, and diffused ambient lighting. Heavy drop shadows are omitted entirely.

1. **Base Tier (Ground):** Solid canvas (`#FAFAFC`).
2. **Surface Tier (Cards & Panels):** Frosted glass panels using `rgba(255, 255, 255, 0.82)` with `backdrop-filter: blur(16px)` and a crisp 1px stroke of `#E2E8F0`.
3. **Elevated Tier (Hover & Floating Elements):** Active problem cards and popovers shift to `rgba(255, 255, 255, 0.95)` with a multi-layered ambient shadow: `0 4px 20px -2px rgba(15, 23, 42, 0.04), 0 12px 32px -4px rgba(37, 99, 235, 0.06)`.
4. **Command & Modal Tier:** Global AI Search input and citation flyouts hover with `0 20px 48px -8px rgba(15, 23, 42, 0.08)` bordered by a deliberate 1px blend of `rgba(37, 99, 235, 0.18)` and `#E2E8F0`.

## Shapes

The system uses a unified corner hierarchy derived from Apple-style continuous curves:

- **Large Modules & Modal Surfaces:** 24px (`rounded-xl` equivalent via token scaling) for primary search modules, main discovery cards, and intelligence panels.
- **Embedded Containers & Cards:** 16px (`rounded-lg`) for sub-panels, citation modules, and analytical charts.
- **Interactive Controls:** 8px to 10px for input fields, buttons, and segmented pickers.
- **Data Badges & Citations:** Pill-radius (`9999px`) for frequency badges, AI cluster chips, and status indicators.

## Components

### 1. Global AI Search / Command Bar
- **Form:** Centered, prominent omnibar with 20px vertical padding, 24px horizontal padding, 20px rounded radius.
- **State:** Resting border `#E2E8F0` with frosted white interior; focused border `#2563EB` with `0 0 0 3px rgba(37, 99, 235, 0.12)`.
- **Details:** Integrated keyboard shortcut badge (`⌘K`), quick-filter segmented pills (e.g., "B2B SaaS", "DevTools", "E-commerce VN"), and inline loader driven by an electric-blue shimmer pulse.

### 2. Problem Intelligence Cards
- **Structure:** 1px `#E2E8F0` border, `16px` border-radius, `space-lg` internal padding.
- **Header:** Problem Title (`headline-sm`), discovery date, and a Severity Badge anchored to the top-right.
- **Severity Badge Rules:**
  - *High Severity:* `#EF4444` label, `#FEF2F2` background, hairline border `rgba(239, 68, 68, 0.2)`.
  - *Opportunity Signal:* `#10B981` label, `#ECFDF5` background.
- **Metadata Tray:** Horizontal strip containing volume indicators, trend graphs (sparklines in `#2563EB`), and citation references.

### 3. Citations & Evidence Tags
- **Appearance:** Compact chips (`label-caps`), background `#F1F5F9`, color `#0F172A`, 9999px border-radius.
- **Interaction:** Hover triggers an instant micro-popover displaying original source snippet, platform icon (Reddit, ProductHunt, App Store, G2), timestamp, and verified link indicator.

### 4. Buttons & CTAs
- **Primary:** Background `#2563EB`, text `#FFFFFF`, font-weight 500. Micro-interaction: subtle scale down (`0.985`) on click, glowing ring highlight on focus.
- **Secondary / Ghost:** Transparent background, text `#0F172A`, border 1px `#E2E8F0`, hover background `#F8FAFC`.
- **Destructive:** Background `#FEF2F2`, border 1px `rgba(239, 68, 68, 0.2)`, text `#EF4444`.

### 5. Input Fields & Form Controls
- **Inputs:** Height 44px, background `rgba(255, 255, 255, 0.9)`, border 1px `#E2E8F0`, 10px radius, text `body-md`. Focus transitions border to `#2563EB` with zero layout shift.
- **Checkboxes & Radios:** 18px custom controls with smooth SVG check/dot transition in `#2563EB`, subtle `#CBD5E1` resting border.

### 6. Vietnamese Language Adaptations
- Accented glyphs maintain a mandatory 4px line-height ceiling buffer to prevent diacritic clipping on characters such as `Ể`, `Ỗ`, `Ự`.
- Truncation logic defaults to word-break boundaries with ellipsis, avoiding syllable fractures common in Vietnamese text strings.