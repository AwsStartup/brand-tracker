# Synthetic fixtures only

All text and source-shaped JSON here is authored for contract tests; not copied from real Reddit posts.
`synthetic/valid-envelope.json`: 7 documents, Company target and sourceUrl=null.
`synthetic/annotations.json`: human-defined labels for MetricCalculator tests, not model predictions.
`reddit/*.json`: synthetic wire responses for public JSON and archive adapter contracts; test permalinks are
source-shaped strings required to check mapping, not real evidence and never displayed as live examples.
`invalid/*.json`: tenant injection, null observed score and missing parent; expected rejection by C# validator.

This is not the 40–60 document golden/evaluation dataset in BT-010. Member AI owns expansion and independent labels.
Do not commit live crawl exports here. Use ignored local-data/ for approved development collection.
