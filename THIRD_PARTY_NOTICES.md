# Third-party notices

## Metronic Demo 10

The BrandTracker React workspace and Admin use Keenthemes Metronic Tailwind React 9.5.0. The project-supplied Vite distribution provides the React primitives and ReUI theme in `frontend/admin/metronic`. The full-width banner uses the supplied Demo 10 HTML 8.2.0 header background at `frontend/public/vendor/metronic/demo10-header-bg.png`. These files remain subject to the Metronic license for this project. The build writes notices for bundled npm dependencies to `frontend/public/admin/THIRD_PARTY_LICENSES.txt`.

## Agent Reach (optional gateway)

The optional Python crawl gateway installs Agent Reach 1.6.1 at commit
`c70ae6da5d39bc90e09ad2ae0575ccc89f31e284` from
https://github.com/Panniantong/Agent-Reach under the MIT license.
Copyright (c) 2025 Agent Eyes. Full license and provenance are in
`third-party/agent-reach/LICENSE` and `third-party/agent-reach/README.md`.
The installed package also includes its upstream license. Its downstream dependencies
retain their respective licenses; this does not grant rights to underlying platform data.

## Geist and Inter fonts

The website serves Geist and Inter fonts locally, distributed under the SIL Open Font License 1.1. Font files were retrieved from Google Fonts. The corresponding copyright statements and complete licenses are in `frontend/public/fonts/geist-OFL.txt` and `frontend/public/fonts/inter-OFL.txt`.

Upstream: https://github.com/vercel/geist-font and https://github.com/rsms/inter.

## youtube-comment-downloader

YouTubeClient.cs adapts the public-page and continuation traversal approach of https://github.com/egbertbouman/youtube-comment-downloader, reviewed 2026-10-03. The C# implementation includes its own persistence and source error handling.

The MIT License (MIT)

Copyright (c) 2015 Egbert Bouman

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.



## Arctic Shift

ArcticShiftClient.cs is an independently written client for the public API documented at https://github.com/ArthurHeitmann/arctic_shift/blob/master/api/README.md. No Arctic Shift server source is bundled. Access to the service and rights to underlying data are separate from this application.

## D3 7.9.0

The information network uses the locally bundled D3 distribution (`wwwroot/vendor/d3.v7.9.0.min.js`), obtained from the pinned npm package via https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js. D3 is copyright 2010–2023 Mike Bostock, ISC license. The full license is retained in `wwwroot/vendor/d3.LICENSE`. No graph data is sent to a CDN; all rendering happens in the browser.

## Facebook public comment protocol

FacebookClient.cs adapts GraphQL request identifiers and field mappings from https://github.com/mohdtalal3/facebook_post_comment_scraper at commit 0c33360a15c1df52712b8abeaa13d38e79cc7ba5. Copyright (c) 2026 Muhammad Talal, MIT. Full license: third-party/facebook_post_comment_scraper/LICENSE.

FacebookCommentContext.cs also uses the parent-story field paths described in that commit's scraper/comments.py. ID validation, budgeted collection and persistence are implemented locally. Other repositories evaluated in docs/facebook-library-review-and-reader.vi.md are not bundled as dependencies.

## Native platform search

The browser search workflow is informed by galihkjaya/threadscraper's searcher.py (MIT; existing attribution in third-party). It opens each platform's own search interface and reads visible post links. The implementation uses Playwright 1.63.0 (Apache-2.0), installed through tools/native-search/package-lock.json; no browser session is bundled.

## MailKit and MimeKit

Email notifications use MailKit 4.18.1 and its MimeKit 4.18.1 dependency via NuGet, licensed under MIT (Jeffrey Stedfast and contributors). Upstream: https://github.com/jstedfast/MailKit and https://github.com/jstedfast/MimeKit. SMTP credentials and provider services are not bundled. Package license expressions are recorded in their NuGet metadata; transitive dependencies retain their own licenses.

## Apache ECharts 6.1.0

The system analytics dashboard uses the pinned npm package `echarts@6.1.0` (Apache-2.0), loaded locally from `wwwroot/vendor/echarts.v6.1.0.min.js` only when the admin dashboard opens. Full upstream LICENSE and NOTICE are retained in `wwwroot/vendor/echarts.LICENSE` and `wwwroot/vendor/echarts.NOTICE`, including bundled-component notices. Upstream: https://github.com/apache/echarts/releases/tag/6.1.0. SHA-256 of the bundled distribution: `b66b25aeb4df84e33199dc21694014d336d222cbd9deb0e5a7c14bd6aa0d0fd0`. Chart data is rendered locally and is not sent to a CDN.


## React and Apache ECharts

The workspace and Admin bundles use React and React DOM 19.3.1 under the MIT license. The SQL-backed analytics use Apache ECharts under the Apache License 2.0.

Bundled dependency license texts are retained in `frontend/public/admin/THIRD_PARTY_LICENSES.txt`, generated from the installed packages included by the bundle. Source/output hashes are recorded in `frontend/admin/build-manifest.json`. The build lifts the package's named CSS layer via PostCSS to integrate with this app's existing unlayered CSS; it does not modify component logic. Minia/IBM Plex sample assets are no longer bundled in the product. The originally supplied local template is outside the deployed build.

## Public anonymous crawl adapters — 2026-11-18

Optional isolated workers use DDGS (MIT), youtube-comment-downloader (MIT), and the yt-dlp base package (Unlicense). Immutable source commits/archive hashes are recorded in `tools/public-crawl/upstream-pins.json`; full upstream license texts and scope are retained in `third-party/public-crawl/NOTICE.md` and `third-party/public-crawl/licenses/`. The workers do not bundle optional player runtimes or download media. Transitive packages retain their distribution licenses in the installed venvs.

## 3d-force-graph — 1.80.2

BrandTracker self-hosts the upstream UMD renderer under `frontend/public/vendor/3d-force-graph.v1.80.2.min.js`. License: MIT. Runtime dependency notices are retained in `frontend/public/vendor/3d-force-graph.NOTICES.txt`; npm integrity, artifact SHA-256 and upstream source are recorded in `frontend/public/vendor/3d-force-graph.provenance.json`. The original BrandTracker adapter and Data Lab do not include GitNexus or Twenty application source.
