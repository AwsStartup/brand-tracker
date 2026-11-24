BrandTracker invokes these independently installed libraries through its own JSON adapter protocol. Upstream code is not copied into the .NET assemblies.

| Adapter | Upstream | License | Pin |
|---|---|---|---|
| facebook-gql | https://github.com/XD-MHLOO/facebook-gql-scraper | MIT | `tools/crawl-tools/upstream-pins.json` |
| tiktok-api | https://github.com/davidteather/TikTok-Api | MIT | same manifest |
| asyncpraw | https://github.com/praw-dev/asyncpraw | BSD-2-Clause, upstream PRAW notice retained | same manifest; stable 8.0.3 |
| evil0ctal | https://github.com/Evil0ctal/Douyin_TikTok_Download_API | Apache-2.0 | remote v5 API connector only; server not bundled |

Copyright and license texts are retained in `licenses/`. The Evil0ctal connector uses HTTPX (BSD-3-Clause), installed separately in its venv. Transitive licenses remain in installed distributions. Source snapshots, SHA-256 archive checksums and Windows/Python 3.10 dependency constraints are recorded; an upstream upgrade requires contract tests and a new reviewed pin.
