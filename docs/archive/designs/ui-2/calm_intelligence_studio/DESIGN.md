---
name: Calm Intelligence Studio
colors:
  surface: '#faf8fe'
  surface-dim: '#dad9df'
  surface-bright: '#faf8fe'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f4f3f8'
  surface-container: '#eeedf3'
  surface-container-high: '#e9e7ed'
  surface-container-highest: '#e3e2e7'
  on-surface: '#1a1b1f'
  on-surface-variant: '#414753'
  inverse-surface: '#2f3034'
  inverse-on-surface: '#f1f0f5'
  outline: '#727784'
  outline-variant: '#c1c6d5'
  surface-tint: '#005cba'
  primary: '#004e9f'
  on-primary: '#ffffff'
  primary-container: '#0066cc'
  on-primary-container: '#dfe8ff'
  inverse-primary: '#aac7ff'
  secondary: '#5f5e60'
  on-secondary: '#ffffff'
  secondary-container: '#e2dfe1'
  on-secondary-container: '#636264'
  tertiary: '#005e21'
  on-tertiary: '#ffffff'
  tertiary-container: '#00792d'
  on-tertiary-container: '#98ffa1'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d7e3ff'
  primary-fixed-dim: '#aac7ff'
  on-primary-fixed: '#001b3e'
  on-primary-fixed-variant: '#00458e'
  secondary-fixed: '#e4e2e4'
  secondary-fixed-dim: '#c8c6c8'
  on-secondary-fixed: '#1b1b1d'
  on-secondary-fixed-variant: '#474649'
  tertiary-fixed: '#72fe88'
  tertiary-fixed-dim: '#53e16f'
  on-tertiary-fixed: '#002107'
  on-tertiary-fixed-variant: '#00531c'
  background: '#faf8fe'
  on-background: '#1a1b1f'
  surface-variant: '#e3e2e7'
typography:
  display:
    fontFamily: Inter
    fontSize: 44px
    fontWeight: '700'
    lineHeight: 52px
    letterSpacing: -0.025em
  headline-lg:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Inter
    fontSize: 26px
    fontWeight: '700'
    lineHeight: 34px
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Inter
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 30px
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: Inter
    fontSize: 17px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: -0.005em
  body-md:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: 0em
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 17px
    letterSpacing: 0em
  label-caps:
    fontFamily: JetBrains Mono
    fontSize: 10px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.08em
  label-tag:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.01em
  code-inline:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
    letterSpacing: -0.01em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.25rem
  gutter-mobile: 0.75rem
  margin: 2rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.875rem
  space-lg: 1.25rem
  space-xl: 2rem
---

## Brand & Style

This design system embodies the calculated clarity of Apple interface engineering merged with the razor-sharp density of modern intelligence workspaces (such as Linear and Perplexity). It serves founders, product directors, and AI researchers navigating dense social signal data, conversational graph structures, and semantic extraction engines.

The interface evokes quiet confidence, intellectual rigor, and tactile composure. There are no distracting neon glows, loud dropshadows, or heavy illustrative gimmicks. The visual language relies on:
- **Warm Architectural Canvas:** Soft, light-mode background tones that reduce eye fatigue across multi-hour analytical sessions.
- **Precision Micro-Surfaces:** Razor-thin hairline borders that separate analytical layers with optical accuracy rather than blurred elevations.
- **Controlled Density:** Information-dense layouts balanced by deliberate macro-whitespace, yielding an airy yet deeply capable desktop environment.

## Colors

The palette is tuned around authentic Apple hardware and HIG values, prioritizing contrast, neutral purity, and subtle semantic coding.

### Key Palettes & Tone Hierarchy
- **Canvas Base:** `#FBFBFA` provides an organic, warm off-white foundation, layered over with `#F5F5F7` for structural sections and `#FFFFFF` for interactive cards and search inputs.
- **Typography & Dark Neutrals:**
  - Primary text: `#1D1D1F` (high-contrast, deep graphite black).
  - Secondary/Supporting text: `#424245` (neutral charcoal).
  - Tertiary/Muted meta labels: `#86868B` (refined slate grey).
- **Intelligent Accent:** `#0066CC` (SF Cobalt) anchors key callouts, selected segment pills, primary action buttons, and focal semantic words. Hover states elevate to `#0A84FF`.
- **Delicate Hairlines:** `#E5E5EA` and `#D2D2D7` define internal cell grids, table separators, and container borders without visual weight.
- **Semantic Signals:**
  - Success/Live: Emerald `#34C759` (subtle tint background: `#EBF9F0`).
  - Warning/Attention: Amber `#FF9500` (subtle tint background: `#FFF8EB`).
  - Insight/Entity: Royal Violet `#5856D6` (subtle tint background: `#F1F0FB`).
  - Neutral badge: Slate `#8E8E93` (subtle tint background: `#F2F2F7`).

## Typography

Typography prioritizes extreme neutrality, systematic proportions, and legible data rendering across high-density research consoles.

- **Primary Stack:** `Inter` handles all UI labels, body text, and prominent headers, capturing the SF Pro system aesthetic across web platforms.
- **Monospace Stack:** `JetBrains Mono` handles metadata strings, timestamps, counter badges, keyboard shortcut chips (`⌘K`), and technical status tokens.
- **Rhythm & Weights:** Headings favor bold 700 and semi-bold 600 with tight negative tracking (`-0.02em`) to mirror native macOS typography. Body hierarchy relies strictly on color shifts (`#1D1D1F` to `#86868B`) rather than exaggerated weight variations.

## Layout & Spacing

Layouts adhere to an adaptive modular workbench model:
- **Desktop Grid:** A 12-column grid system capped at a maximum width of `1440px` with `2rem` outer margins and `1.25rem` gutters. Analytical sidebars (e.g., query filters, node inspection drawers) utilize fixed utility columns (`280px` to `340px`), allowing main content canvases to fluidly span remaining columns.
- **Tablet / Mobile Adaptation:** At `<1024px`, analytical consoles collapse auxiliary filter panels into collapsible sheet drawers or inline disclosure pills. Outer margins scale down to `1rem`.
- **Rhythm Principle:** Internal card padding is tight and calculated (`space-md` to `space-lg`), while sectional separation relies on clean macro-groupings (`space-xl` and higher) to maintain clarity.

## Elevation & Depth

Visual separation relies on delicate boundary definition rather than dramatic shadow blur:

- **Hairline Definition:** Structural containment is achieved with a 1px solid border (`#E5E5EA` against `#FFFFFF`, and `#D2D2D7` against muted canvases).
- **Subtle Surface Stack:** Depth is communicated by surface stacking:
  1. Base canvas (`#FBFBFA` or `#F5F5F7`).
  2. Structural panel container (`#FFFFFF` with `#E5E5EA` border).
  3. Elevated interactive overlay or floating search bar (`#FFFFFF` with a featherweight ambient shadow: `0 1px 3px rgba(0, 0, 0, 0.04), 0 8px 24px rgba(0, 0, 0, 0.03)`).
- **Glassmorphic Navigation:** Top navigation bars and sticky utility toolbars employ subtle frosted glass (`backdrop-filter: blur(20px); background: rgba(251, 251, 250, 0.85)` with a bottom 1px divider in `#E5E5EA`).

## Shapes

The geometry reflects Apple's continuous squircle design:
- Interactive inputs, buttons, and cards default to `0.5rem` (`8px`) or `0.75rem` (`12px`) for balanced corner tension.
- Status badges, category pills, filter tokens, and keyboard key hints use full pill radiuses (`9999px`) to create distinction between navigational surfaces and semantic tags.
- Large canvas panels and workspace frames feature `1rem` (`16px`) corners with 1px hairline enclosures.

## Components

### Buttons
- **Primary:** Filled `#0066CC` background, pure white `#FFFFFF` label, `8px` corner radius, `8px 16px` padding. Transitions on hover to `#0A84FF`.
- **Secondary / Ghost:** `#FFFFFF` background, 1px border in `#D2D2D7`, text `#1D1D1F`. Subtle hover background `#F5F5F7`.
- **Utility / Icon Buttons:** `32px` square with `#F5F5F7` background or hairline outline, housing precise 16px monochrome vector icons.

### Inputs & Omnisearch Box
- **Search Bar:** Elevated `#FFFFFF` surface with `1px solid #E5E5EA`, rounded `12px` to `16px`. Accommodates leading search glyph, query input, source filter badges, shortcut chips (`⌘K`), and an embedded right-aligned action trigger.
- **Form Selectors & Filters:** Compact dropdown selectors with `34px` height, subtle arrow glyphs, and hairline borders.

### Tags & Semantic Badges
- Miniature tags set in `11px` Inter medium with `2px 8px` padding and `9999px` border radius.
- Backgrounds use 10% semantic tint (e.g., `#EBF9F0` for green, `#FFF8EB` for amber, `#F1F0FB` for violet) paired with darkened full-saturation text for WCAG AAA contrast.

### Information Cards & Graph Canvas
- **Evidence Card:** White surface, hairline border `#E5E5EA`, flat hierarchy with metadata header, quote text in primary neutral, and inline source citation links with subtle arrow indicators (`Mở hội thoại →`).
- **Graph & Matrix View:** Dot-grid pattern canvas (`#E5E5EA` dots on `#FBFBFA`), crisp circular node markers with monospaced scalar values, and dynamic connection hairlines (`#D2D2D7`).

### Checkboxes & Segmented Controls
- **Segmented Controls:** Enclosed pill group inside `#E5E5EA` track with pure white active indicator pill and crisp micro-type.
- **Checkboxes:** `16px` rounded square (`4px` radius) with `1.5px` border in `#86868B`, transitioning to `#0066CC` fill with white checkmark when checked.