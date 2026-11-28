# Public crawl upstream notices

Snapshots are cloned under the gitignored .upstream/public-crawl directory and installed by immutable archive SHA-256. Full commit/checksum provenance is in tools/public-crawl/upstream-pins.json.

| Adapter | Upstream | License |
|---|---|---|
| ddgs | https://github.com/deedy5/ddgs | MIT |
| yt-dlp | https://github.com/yt-dlp/yt-dlp | Unlicense |
| youtube-comments | https://github.com/egbertbouman/youtube-comment-downloader | MIT |

License texts are retained in licenses/. Packages are installed in isolated venvs, not vendored wholesale into the API assembly. Transitive packages retain distribution license metadata in their venvs. The yt-dlp integration installs the base package, does not download media, and does not bundle optional player runtimes or binaries.

The original BrandTracker adapter adds bounds, request pacing, source validation, honest sampling warnings and the gateway protocol. No login credentials are required for these three adapters; upstream/public-service availability is not guaranteed.

