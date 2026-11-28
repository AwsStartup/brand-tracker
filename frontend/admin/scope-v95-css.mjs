import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');
const templateDist = path.join(
  repoRoot,
  'template-dashboard',
  'Metronic v9.5.0',
  'Metronic v9.5.0',
  'metronic-tailwind-html-demos',
  'dist',
);
const sourceCssPath = path.join(templateDist, 'assets', 'css', 'styles.css');
const outCssPath = path.join(here, 'src', 'v95-demo10-scoped.css');
const publicMediaDir = path.join(repoRoot, 'frontend', 'public', 'admin-v95', 'media');

const SKIP_VENDOR_PATTERN = /(\.fc-|table\.dataTable|\.dt-|\.leaflet-|\.pcr-app|\[data-vc-|apexcharts)/;

function splitSelectors(selectorStr) {
  const result = [];
  let current = '';
  let depth = 0;
  let quote = null;
  for (let i = 0; i < selectorStr.length; i++) {
    const ch = selectorStr[i];
    if (quote) {
      current += ch;
      if (ch === quote && selectorStr[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (current.trim()) result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) result.push(current.trim());
  return result;
}

const DARK_SCOPE = ':is(.bt-admin-shell:is(.dark, [data-theme="dark"]), .bt-admin-portal:is(.dark, [data-theme="dark"]))';

function transformSingleSelector(rawSel, bucket) {
  let sel = rawSel.trim();
  if (!sel) return null;

  // Skip unused 3rd-party calendar/map/datatable/colorpicker bloat
  if (SKIP_VENDOR_PATTERN.test(sel)) return null;

  // Root / host / html / body mappings
  if (sel === ':root' || sel === ':host' || sel === 'html' || sel === 'body') {
    return ':is(#main, body) .bt-admin-shell, .bt-admin-portal';
  }
  if (sel === '.dark' || sel === ':root.dark' || sel === 'html.dark' || sel === ':root[data-bs-theme=dark]') {
    return `:is(#main, body) ${DARK_SCOPE}`;
  }

  // Replace Tailwind v4 dark variant `:is(.dark *)`
  sel = sel.replace(/:is\(\.dark \*\)/g, `:is(${DARK_SCOPE} *)`);
  // Replace `.dark ` ancestor selectors (e.g. `.dark .kt-select` or `:is(.dark .kt-checkbox)`)
  sel = sel.replace(/(^|[\s(])\.dark\s+/g, `$1${DARK_SCOPE} `);

  if (bucket === 'theme') {
    if (sel.includes('.bt-admin-shell')) return `:is(#main, body) ${sel}`;
    return `:is(#main, body) .bt-admin-shell ${sel}`;
  }

  if (bucket === 'base') {
    // Pseudo-elements cannot live inside :where(), so scope wildcard reset cleanly
    if (sel.includes('::before') || sel.includes('::after') || sel.includes('::placeholder') || sel.startsWith('::-webkit-') || sel.startsWith(':-moz-')) {
      const parts = sel.split(',').map((s) => s.trim());
      return parts
        .map((p) => {
          if (p === '*') return ':is(#main, body) :where(.bt-admin-shell) *';
          if (p.startsWith('::') || p.startsWith(':-')) return `:is(#main, body) :where(.bt-admin-shell) ${p}, :is(#main, body) :where(.bt-admin-shell) *${p}`;
          return `:is(#main, body) :where(.bt-admin-shell) ${p}`;
        })
        .join(', ');
    }
    return `:is(#main, body) .bt-admin-shell :where(${sel})`;
  }

  if (bucket === 'components') {
    if (sel.includes('.bt-admin-shell')) {
      return `:is(#main, body):not(#_v95c) ${sel}`;
    }
    return `:is(#main, body):not(#_v95c) .bt-admin-shell ${sel}, .bt-admin-portal ${sel}`;
  }

  // utilities bucket — highest specificity so utilities always beat kt-* components & base resets
  if (sel.includes('.bt-admin-shell')) {
    return `:is(#main, body):not(#_v95c):not(#_v95u) ${sel}`;
  }
  return `:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell ${sel}, .bt-admin-portal:not(#_v95u) ${sel}`;
}

function scopeNode(node, bucket) {
  if (node.type === 'rule') {
    const mapped = [];
    for (const s of splitSelectors(node.selector)) {
      const next = transformSingleSelector(s, bucket);
      if (next) mapped.push(next);
    }
    if (mapped.length === 0) return null;
    const clone = node.clone();
    clone.selector = mapped.join(', ');
    // Rewrite relative media URLs if any
    clone.walkDecls((decl) => {
      if (decl.value.includes('url(')) {
        decl.value = decl.value
          .replace(/url\((['"]?)(?:\.\.\/|assets\/)?media\//g, 'url($1/admin-v95/media/');
      }
    });
    return clone;
  }

  if (node.type === 'atrule') {
    if (node.name === 'keyframes' || node.name === '-webkit-keyframes' || node.name === 'property') {
      return node.clone();
    }
    if (!node.nodes) return null;
    const clone = node.clone({ nodes: [] });
    for (const child of node.nodes) {
      const scopedChild = scopeNode(child, bucket);
      if (scopedChild) clone.append(scopedChild);
    }
    return clone.nodes && clone.nodes.length > 0 ? clone : null;
  }

  return null;
}

async function copyMediaAssets() {
  const srcMedia = path.join(templateDist, 'assets', 'media');
  await fs.mkdir(path.join(publicMediaDir, 'app'), { recursive: true });
  await fs.mkdir(path.join(publicMediaDir, 'images'), { recursive: true });
  await fs.mkdir(path.join(publicMediaDir, 'illustrations'), { recursive: true });
  await fs.mkdir(path.join(publicMediaDir, 'brand-logos'), { recursive: true });
  await fs.mkdir(path.join(publicMediaDir, 'file-types'), { recursive: true });

  const copies = [
    ['app/default-logo.svg', 'app/default-logo.svg'],
    ['app/default-logo-dark.svg', 'app/default-logo-dark.svg'],
    ['app/mini-logo-circle.svg', 'app/mini-logo-circle.svg'],
    ['app/mini-logo-circle-dark.svg', 'app/mini-logo-circle-dark.svg'],
    ['app/mini-logo-circle-primary.svg', 'app/mini-logo-circle-primary.svg'],
    ['app/mini-logo-circle-success.svg', 'app/mini-logo-circle-success.svg'],
    ['images/2600x1200/bg-5.png', 'images/bg-5.png'],
    ['images/2600x1200/bg-5-dark.png', 'images/bg-5-dark.png'],
    ['illustrations/10.svg', 'illustrations/10.svg'],
    ['illustrations/10-dark.svg', 'illustrations/10-dark.svg'],
    ['illustrations/11.svg', 'illustrations/11.svg'],
    ['illustrations/11-dark.svg', 'illustrations/11-dark.svg'],
    ['illustrations/19.svg', 'illustrations/19.svg'],
    ['illustrations/19-dark.svg', 'illustrations/19-dark.svg'],
    ['illustrations/21.svg', 'illustrations/21.svg'],
    ['illustrations/21-dark.svg', 'illustrations/21-dark.svg'],
    ['illustrations/29.svg', 'illustrations/29.svg'],
    ['illustrations/29-dark.svg', 'illustrations/29-dark.svg'],
    ['illustrations/32.svg', 'illustrations/32.svg'],
    ['illustrations/32-dark.svg', 'illustrations/32-dark.svg'],
    ['illustrations/33.svg', 'illustrations/33.svg'],
    ['illustrations/33-dark.svg', 'illustrations/33-dark.svg'],
    ['brand-logos/google.svg', 'brand-logos/google.svg'],
    ['brand-logos/youtube.svg', 'brand-logos/youtube.svg'],
    ['brand-logos/facebook.svg', 'brand-logos/facebook.svg'],
    ['brand-logos/github.svg', 'brand-logos/github.svg'],
    ['brand-logos/slack.svg', 'brand-logos/slack.svg'],
    ['brand-logos/stripe.svg', 'brand-logos/stripe.svg'],
    ['file-types/mail.svg', 'file-types/mail.svg'],
    ['file-types/pdf.svg', 'file-types/pdf.svg'],
    ['file-types/excel.svg', 'file-types/excel.svg'],
  ];

  let copiedCount = 0;
  for (const [relSrc, relDst] of copies) {
    try {
      await fs.copyFile(path.join(srcMedia, relSrc), path.join(publicMediaDir, relDst));
      copiedCount++;
    } catch {
      // Optional asset not present in dist; skip cleanly
    }
  }
  return copiedCount;
}

const rawCss = await fs.readFile(sourceCssPath, 'utf8');
const root = postcss.parse(rawCss, { from: sourceCssPath });

const globalsBucket = [];
const themeBucket = [];
const baseBucket = [];
const componentsBucket = [];
const utilitiesBucket = [];

for (const node of root.nodes) {
  if (node.type === 'atrule' && node.name === 'layer') {
    const layerName = node.params.trim();
    if (!node.nodes) continue; // `@layer theme, base, components, utilities;` declaration
    if (layerName === 'properties') {
      globalsBucket.push(node.clone());
      continue;
    }
    const targetBucket =
      layerName === 'theme'
        ? themeBucket
        : layerName === 'base'
          ? baseBucket
          : layerName === 'utilities'
            ? utilitiesBucket
            : componentsBucket;
    for (const child of node.nodes) {
      const scoped = scopeNode(child, layerName === 'utilities' ? 'utilities' : layerName === 'base' ? 'base' : layerName === 'theme' ? 'theme' : 'components');
      if (scoped) targetBucket.push(scoped);
    }
  } else if (node.type === 'atrule' && (node.name === 'property' || node.name === 'keyframes')) {
    globalsBucket.push(node.clone());
  } else if (node.type === 'rule') {
    const scoped = scopeNode(node, 'theme');
    if (scoped) themeBucket.push(scoped);
  }
}

const outRoot = postcss.root();
outRoot.append(
  postcss.comment({
    text: ' Generated from Metronic v9.5.0 Tailwind HTML Demo 10 dist/assets/css/styles.css — Scoped strictly to .bt-admin-shell & .bt-admin-portal ',
  }),
);
for (const n of globalsBucket) outRoot.append(n);
for (const n of themeBucket) outRoot.append(n);
for (const n of baseBucket) outRoot.append(n);
for (const n of componentsBucket) outRoot.append(n);
for (const n of utilitiesBucket) outRoot.append(n);

const enterpriseOverrides = String.raw`
/* Metronic v9.5.0 Demo 10 — BrandTracker WCAG AA & 3-Layer Tonal Tokens */
:is(#main, body) .bt-admin-shell,
.bt-admin-portal {
  --background: #ffffff;
  --foreground: #071437;
  --card: #ffffff;
  --card-foreground: #071437;
  --popover: #ffffff;
  --popover-foreground: #071437;
  --primary: #006ae6;
  --primary-foreground: #ffffff;
  --secondary: #f1f5f9;
  --secondary-foreground: #1e293b;
  --muted: #f4f6fa;
  --muted-foreground: #4b5675;
  --accent: #f1f5fb;
  --accent-foreground: #0f172a;
  --destructive: #dc2626;
  --destructive-foreground: #ffffff;
  --mono: #13141c;
  --mono-foreground: #ffffff;
  --border: #dce3ee;
  --input: #cbd5e1;
  --ring: #006ae6;
  --radius: 8px;
  /* Pin Tailwind v4 spacing & typography tokens to 16px root scale so Web Product v8 html{font-size:13px/12px} never shrinks Admin v9.5 */
  --spacing: 4px;
  --text-2xs: 11.5px;
  --text-2xs--line-height: 16px;
  --text-xs: 12px;
  --text-xs--line-height: 16px;
  --text-sm: 14px;
  --text-sm--line-height: 20px;
  --text-base: 15px;
  --text-base--line-height: 22px;
  --text-lg: 18px;
  --text-lg--line-height: 26px;
  --text-xl: 20px;
  --text-xl--line-height: 28px;
  --text-2xl: 24px;
  --text-2xl--line-height: 30px;
  --text-3xl: 30px;
  --text-3xl--line-height: 36px;
  font-size: 14px;
  font-family: Inter, system-ui, -apple-system, sans-serif;
}

html[data-theme="dark"] :is(#main, body) .bt-admin-shell,
html:not([data-theme="light"]) :is(#main, body) .bt-admin-shell:is(.dark, [data-theme="dark"]),
html[data-theme="dark"] .bt-admin-portal,
html:not([data-theme="light"]) .bt-admin-portal:is(.dark, [data-theme="dark"]) {
  --background: #11131a;
  --foreground: #f8fafc;
  --card: #181b24;
  --card-foreground: #f8fafc;
  --popover: #1b1e28;
  --popover-foreground: #f8fafc;
  --primary: #2563eb;
  --primary-foreground: #ffffff;
  --secondary: #222634;
  --secondary-foreground: #e2e8f0;
  --muted: #141720;
  --muted-foreground: #9fb0c7;
  --accent: #222634;
  --accent-foreground: #f8fafc;
  --destructive: #ef4444;
  --destructive-foreground: #ffffff;
  --mono: #f8fafc;
  --mono-foreground: #0f172a;
  --border: #2a2f40;
  --input: #343b50;
  --ring: #3b82f6;
}

/* Metronic v9.5 Demo 10 Callout Backgrounds (settings-enterprise.html & api-keys.html) */
:is(#main, body):not(#_v95c) .bt-admin-shell :is(.upgrade-bg, .user-access-bg, .entry-callout-bg) {
  background-image: url('/admin-v95/media/images/bg-5.png');
}

html[data-theme="dark"] :is(#main, body):not(#_v95c) .bt-admin-shell :is(.upgrade-bg, .user-access-bg, .entry-callout-bg),
html:not([data-theme="light"]) :is(#main, body):not(#_v95c) .bt-admin-shell:is(.dark, [data-theme="dark"]) :is(.upgrade-bg, .user-access-bg, .entry-callout-bg) {
  background-image: url('/admin-v95/media/images/bg-5-dark.png');
}

/* Ensure WCAG AA >= 4.5:1 on all Metronic v9.5 kt-badge variants in Light & Dark modes */
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-xs,
.bt-admin-portal .kt-badge-xs {
  font-size: 11.5px;
}
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline,
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-secondary,
.bt-admin-portal .kt-badge-outline,
.bt-admin-portal .kt-badge-outline.kt-badge-secondary {
  background-color: #f8fafc;
  border-color: #cbd5e1;
  color: #334155;
}
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-warning,
.bt-admin-portal .kt-badge-outline.kt-badge-warning {
  background-color: #fffbeb;
  border-color: #fde68a;
  color: #92400e;
}
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-success,
.bt-admin-portal .kt-badge-outline.kt-badge-success {
  background-color: #f0fdf4;
  border-color: #bbf7d0;
  color: #166534;
}
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-primary,
.bt-admin-portal .kt-badge-outline.kt-badge-primary {
  background-color: #eff6ff;
  border-color: #bfdbfe;
  color: #1d4ed8;
}
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-destructive,
.bt-admin-portal .kt-badge-outline.kt-badge-destructive {
  background-color: #fef2f2;
  border-color: #fecaca;
  color: #b91c1c;
}
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-info,
.bt-admin-portal .kt-badge-outline.kt-badge-info {
  background-color: #f5f3ff;
  border-color: #ddd6fe;
  color: #5b21b6;
}
html[data-theme="dark"] :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline,
html[data-theme="dark"] :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-secondary,
html:not([data-theme="light"]) :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell:is(.dark, [data-theme="dark"]) .kt-badge-outline,
html:not([data-theme="light"]) :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-secondary,
html[data-theme="dark"] .bt-admin-portal .kt-badge-outline,
html[data-theme="dark"] .bt-admin-portal .kt-badge-outline.kt-badge-secondary,
html:not([data-theme="light"]) .bt-admin-portal:is(.dark, [data-theme="dark"]) .kt-badge-outline,
html:not([data-theme="light"]) .bt-admin-portal:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-secondary {
  background-color: #1e2330;
  border-color: #384158;
  color: #e2e8f0;
}
html[data-theme="dark"] :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-primary,
html:not([data-theme="light"]) :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-primary,
html[data-theme="dark"] .bt-admin-portal .kt-badge-outline.kt-badge-primary,
html:not([data-theme="light"]) .bt-admin-portal:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-primary {
  background-color: rgba(30, 58, 138, 0.38);
  border-color: #1e40af;
  color: #93c5fd;
}
html[data-theme="dark"] :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-success,
html:not([data-theme="light"]) :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-success,
html[data-theme="dark"] .bt-admin-portal .kt-badge-outline.kt-badge-success,
html:not([data-theme="light"]) .bt-admin-portal:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-success {
  background-color: rgba(20, 83, 45, 0.42);
  border-color: #166534;
  color: #6ee7b7;
}
html[data-theme="dark"] :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-warning,
html:not([data-theme="light"]) :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-warning,
html[data-theme="dark"] .bt-admin-portal .kt-badge-outline.kt-badge-warning,
html:not([data-theme="light"]) .bt-admin-portal:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-warning {
  background-color: rgba(113, 63, 18, 0.42);
  border-color: #854d0e;
  color: #fde047;
}
html[data-theme="dark"] :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-destructive,
html:not([data-theme="light"]) :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-destructive,
html[data-theme="dark"] .bt-admin-portal .kt-badge-outline.kt-badge-destructive,
html:not([data-theme="light"]) .bt-admin-portal:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-destructive {
  background-color: rgba(127, 29, 29, 0.42);
  border-color: #991b1b;
  color: #fca5a5;
}
html[data-theme="dark"] :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .kt-badge-outline.kt-badge-info,
html:not([data-theme="light"]) :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-info,
html[data-theme="dark"] .bt-admin-portal .kt-badge-outline.kt-badge-info,
html:not([data-theme="light"]) .bt-admin-portal:is(.dark, [data-theme="dark"]) .kt-badge-outline.kt-badge-info {
  background-color: rgba(76, 29, 149, 0.42);
  border-color: #5b21b6;
  color: #ddd6fe;
}

/* Tinted Card Header & Tabular Numerals + Closed Dialog Guard + Mobile 44px Hit Targets */
:is(#main, body):not(#_v95c) .bt-admin-shell .kt-card-header,
.bt-admin-portal .kt-card-header {
  background-color: #f8fafd;
}
html[data-theme="dark"] :is(#main, body):not(#_v95c) .bt-admin-shell .kt-card-header,
html:not([data-theme="light"]) :is(#main, body):not(#_v95c) .bt-admin-shell:is(.dark, [data-theme="dark"]) .kt-card-header,
html[data-theme="dark"] .bt-admin-portal .kt-card-header,
html:not([data-theme="light"]) .bt-admin-portal:is(.dark, [data-theme="dark"]) .kt-card-header {
  background-color: #1d212d;
}
:is(#main, body) .bt-admin-shell [hidden],
:is(#main, body) .bt-admin-shell dialog:not([open]),
dialog.bt-admin-portal:not([open]) {
  display: none !important;
}

@media (prefers-reduced-motion: reduce) {
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell,
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell *,
  .bt-admin-portal,
  .bt-admin-portal * {
    transition: none !important;
    animation: none !important;
  }
}

/* Supplemental Tailwind v4 responsive & arbitrary utilities used by Admin modules */
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .inset-0, .bt-admin-portal:not(#_v95u) .inset-0 { inset: 0; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .size-\[44px\], .bt-admin-portal:not(#_v95u) .size-\[44px\] { width: 44px; height: 44px; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .size-\[46px\], .bt-admin-portal:not(#_v95u) .size-\[46px\] { width: 46px; height: 46px; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .size-\[48px\], .bt-admin-portal:not(#_v95u) .size-\[48px\] { width: 48px; height: 48px; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .stroke-primary\/30 { stroke: color-mix(in srgb, var(--primary) 35%, transparent); }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .fill-primary\/10 { fill: color-mix(in srgb, var(--primary) 10%, transparent); }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .stroke-green-500\/30 { stroke: rgba(34, 197, 94, 0.35); }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .fill-green-500\/10 { fill: rgba(34, 197, 94, 0.12); }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .stroke-yellow-500\/40 { stroke: rgba(234, 179, 8, 0.45); }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .fill-yellow-500\/15 { fill: rgba(234, 179, 8, 0.14); }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .stroke-red-500\/35 { stroke: rgba(239, 68, 68, 0.38); }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .fill-red-500\/10 { fill: rgba(239, 68, 68, 0.12); }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .stroke-border { stroke: var(--border); }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .fill-muted\/80 { fill: var(--muted); }
/* Shield composite label.kt-input inner <input> from Web Product #main input box borders */
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell label.kt-input > input,
.bt-admin-portal:not(#_v95u) label.kt-input > input {
  border: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
  padding: 0 !important;
  margin: 0 !important;
  height: 100% !important;
  min-height: 0 !important;
  width: 100% !important;
  outline: none !important;
  color: var(--foreground) !important;
}
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .min-h-\[38px\], .bt-admin-portal:not(#_v95u) .min-h-\[38px\] { min-height: 38px; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .max-h-\[84px\], .bt-admin-portal:not(#_v95u) .max-h-\[84px\] { max-height: 84px; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .max-h-\[420px\], .bt-admin-portal:not(#_v95u) .max-h-\[420px\] { max-height: 420px; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .max-h-\[65vh\], .bt-admin-portal:not(#_v95u) .max-h-\[65vh\] { max-height: 65vh; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .max-h-\[70vh\], .bt-admin-portal:not(#_v95u) .max-h-\[70vh\] { max-height: 70vh; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .min-w-\[190px\], .bt-admin-portal:not(#_v95u) .min-w-\[190px\] { min-width: 190px; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .min-w-\[200px\], .bt-admin-portal:not(#_v95u) .min-w-\[200px\] { min-width: 200px; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .min-w-\[240px\], .bt-admin-portal:not(#_v95u) .min-w-\[240px\] { min-width: 240px; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .w-\[min\(94vw\,680px\)\], .bt-admin-portal:not(#_v95u).w-\[min\(94vw\,680px\)\], .bt-admin-portal:not(#_v95u) .w-\[min\(94vw\,680px\)\] { width: min(94vw, 680px); }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .w-\[44\%\] { width: 44%; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .w-\[28\%\] { width: 28%; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .w-\[16\%\] { width: 16%; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .w-\[12\%\] { width: 12%; }
:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .bg-\[length\:620px_290px\] { background-size: 620px 290px; }
@media (min-width: 40rem) {
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .sm\:grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .sm\:col-span-2 { grid-column: span 2 / span 2; }
}
@media (min-width: 48rem) {
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .md\:grid-cols-3, .bt-admin-portal:not(#_v95u) .md\:grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (min-width: 64rem) {
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .lg\:w-\[270px\] { width: 270px; }
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .lg\:w-64 { width: 16rem; }
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .lg\:w-72 { width: 18rem; }
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .lg\:grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@media (min-width: 80rem) {
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .xl\:col-span-2 { grid-column: span 2 / span 2; }
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell .xl\:grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}

@media (max-width: 640px) {
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell :is(button, select, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea, summary, a[href], .kt-btn, [role="tab"], .kt-input, .kt-select) {
    min-height: 44px;
  }
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell label.kt-input {
    min-height: 46px;
    height: 46px;
  }
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell label.kt-input > input {
    min-height: 44px !important;
  }
  :is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell a[href]:not(.kt-btn):not(.bt-admin-nav-link):not(.bt-v95-outline-link):not(.bt-v95-logo-link) {
    display: inline-flex;
    align-items: center;
  }
}
`;

const finalCss = outRoot.toString() + '\n' + enterpriseOverrides;
await fs.writeFile(outCssPath, finalCss, 'utf8');
const copied = await copyMediaAssets();
console.log(`Generated ${outCssPath} (${Math.round(finalCss.length / 1024)} KB) and copied ${copied} template media assets.`);
