# TikTok comments scraper attribution

Source: https://github.com/maja-829/tiktok-comments-scraper
Revision: `53d6805a8d2dfd849e0e02bcddec5ca1d21b880b` (reviewed 2026-10-07).
License: MIT; original notice retained in LICENSE.

`TikTokClient.cs` selectively adapts the public comment endpoint approach and raw field mapping. It does not execute the Python CLI or use its sample fallback. Pagination, reply traversal, strict validation and SQL checkpoint integration are implemented for ProblemRadar.
