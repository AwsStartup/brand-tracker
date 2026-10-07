# Threads scraper attribution

Source: https://github.com/galihkjaya/threadscraper
Revision: `2bde447ebbdfabe45198e6267929e60930a9eebc` (reviewed 2026-10-07).
License: MIT; original notice retained in LICENSE.

`ThreadsClient.cs` adapts the shortcode alphabet, public GraphQL query ID, Relay feature flags and field mapping. It does not execute the Python CLI or ship its browser token collector, keyword search, text cleaner, CSV storage or checkpoint implementation. ProblemRadar adds its own parsing, source validation, anonymous HTTP session, budget accounting, branch traversal and SQL checkpoints.
