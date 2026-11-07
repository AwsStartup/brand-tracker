"""Integrity checks for the generated, deployable Minia library."""
import hashlib
import importlib.util
import json
import re
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'frontend/public'
PAGES = ROOT / 'backend/src/TopProblem.Api/AdminTemplates'


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attributes):
        self.links.extend((tag, key, value) for key, value in attributes
                          if value and key in ('href', 'src', 'poster'))


class MiniaTests(unittest.TestCase):
    def test_complete_inventory(self):
        manifest = json.loads((PUBLIC / 'minia/manifest.json').read_text())
        self.assertEqual(1662, manifest['sourceFiles'])
        self.assertEqual(93, len(manifest['pages']))
        self.assertEqual(51, len(manifest['libraries']))
        self.assertEqual(101, len(list(PAGES.rglob('*.html'))))
        for entry in manifest['pages']:
            self.assertTrue((PAGES / (entry['id'] + '.html')).is_file(), entry['id'])
        # When the supplied source exists, verify it was preserved byte-for-byte.
        source = ROOT / 'Minia_Template'
        if source.exists():
            for entry in manifest['sourceInventory']:
                self.assertEqual(entry['sha256'], hashlib.sha256((source / entry['path']).read_bytes()).hexdigest(), entry['path'])

    def test_php_and_server_configuration_are_never_public(self):
        self.assertFalse(list((PUBLIC / 'minia').rglob('*.php')))
        self.assertFalse(list((PUBLIC / 'minia').rglob('*.sql')))
        for path in PAGES.rglob('*.html'):
            text = path.read_text()
            self.assertNotIn('<?', text, str(path))
            self.assertIn('Trang mẫu', text, str(path))
            self.assertIn('/minia/gallery.js', text)

    def test_every_local_page_and_resource_link_resolves(self):
        for path in PAGES.rglob('*.html'):
            parser = Resources()
            parser.feed(path.read_text())
            for tag, key, value in parser.links:
                url = unquote(urlsplit(value).path)
                if tag == 'base':
                    continue
                if url.startswith('/minia/'):
                    self.assertTrue((PUBLIC / url[1:]).is_file(), (path.name, url))
                if url.startswith('/api/admin/template/'):
                    self.assertTrue((PAGES / (url.removeprefix('/api/admin/template/') + '.html')).is_file(), (path.name, url))

    def test_compiler_never_evaluates_php(self):
        spec = importlib.util.spec_from_file_location('minia_import', ROOT / 'tools/templates/import-minia.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        source = '<p><?php echo $language["Dashboard"]; ?></p><?php system("secret"); ?>'
        self.assertEqual('<p>Dashboard</p>', module.compile_page(source, ROOT, {'Dashboard': 'Dashboard'}))


if __name__ == '__main__':
    unittest.main()
