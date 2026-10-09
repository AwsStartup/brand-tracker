"""Dependency graph, architecture and workflow policy checks without external packages."""
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

root=Path(__file__).resolve().parents[1]
required=['AGENTS.md','CONTRIBUTING.md','SECURITY.md','README.md','docs/mvp-scope.md',
 'docs/team.md','docs/architecture.md','docs/cicd.md','docs/testing.md','docs/IMPLEMENTATION_STATUS.md',
 'docs/planning/backlog.md','docs/planning/backlog.json','docs/planning/github-map.json','BrandTracker.slnx']
for file in required:
    assert (root/file).is_file(),f'Missing {file}'
backlog=json.loads((root/'docs/planning/backlog.json').read_text(encoding='utf-8'))
items={item['key']:item for item in backlog['issues']}
assert len(items)==len(backlog['issues']),'Duplicate backlog key'
visited=set()
def visit(key,active):
    assert key in items,f'Unknown dependency {key}'
    assert key not in active,f'Dependency cycle at {key}'
    if key in visited:
        return
    item=items[key]
    assert item['owner'] in ['huyplay','khanhvuong2005','hoangnhhse183877']
    assert len(item['acceptance'])>=3
    assert item['phase'] in backlog['milestones']
    for dependency in item['depends_on']:
        visit(dependency,active|{key})
    visited.add(key)
for key in items:
    visit(key,set())
for project in (root/'src').glob('*/*.csproj'):
    tree=ET.parse(project)
    for reference in tree.findall('.//ProjectReference'):
        target=reference.attrib['Include']
        assert (project.parent/target).resolve().is_file(),f'Missing project reference {target}'
        if project.parent.name=='BrandTracker.Domain':
            raise AssertionError('Domain must not depend on outer projects')
        if project.parent.name=='BrandTracker.Application':
            assert 'BrandTracker.Domain' in target,'Application references outer layer'
for workflow in (root/'.github/workflows').glob('*.yml'):
    text=workflow.read_text(encoding='utf-8')
    assert 'pull_request_target:' not in text,'No privileged PR checkout workflow'
    assert 'permissions:' in text,f'Explicit permissions missing: {workflow}'
    for action in re.findall(r'uses:\s+([^\s#]+)',text):
        if action.startswith('./'):
            continue
        assert re.fullmatch(r'[\w./-]+@[0-9a-f]{40}',action),f'Unpinned action: {action}'
for file in root.rglob('*.json'):
    if any(part in {'.git','.tools','obj','bin'} for part in file.parts):
        continue
    json.loads(file.read_text(encoding='utf-8-sig'))
print(f'Repository checks PASS: {len(items)} backlog tasks; dependency DAG; project boundaries; action pins; JSON')
