"""Check the structural JSON schema plus canonical valid/invalid boundary examples."""
import json
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker

root=Path(__file__).resolve().parents[1]
schema=json.loads((root/'schemas/ingestion-envelope.v1.schema.json').read_text(encoding='utf-8'))
Draft202012Validator.check_schema(schema)
validator=Draft202012Validator(schema,format_checker=FormatChecker())
validator.validate(json.loads((root/'fixtures/synthetic/valid-envelope.json').read_text(encoding='utf-8')))
bad=json.loads((root/'fixtures/invalid/client-tenant.json').read_text(encoding='utf-8'))
assert not validator.is_valid(bad),'Schema must reject client-selected tenant'
print('Schema PASS: valid envelope and rejected client tenant. Graph/metric semantics covered by C# tests.')
