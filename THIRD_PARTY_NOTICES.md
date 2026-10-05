# Third-party notices

## Geist and Inter fonts

The website serves Geist and Inter fonts locally, distributed under the SIL Open Font License 1.1. Font files were retrieved from Google Fonts. The corresponding copyright statements and complete licenses are in `src/TopProblem.Api/wwwroot/fonts/geist-OFL.txt` and `src/TopProblem.Api/wwwroot/fonts/inter-OFL.txt`.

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
