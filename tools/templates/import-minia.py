#!/usr/bin/env python3
"""Compile the supplied Minia presentation layer without executing PHP.

Run from any directory. Generated pages are served through AdminTemplateEndpoints.
No authentication handler, SMTP configuration or SQL dump enters wwwroot.
"""
import argparse
import hashlib
import html
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'frontend/public/minia'
PAGES = ROOT / 'backend/src/TopProblem.Api/AdminTemplates'
ROUTE = '/api/admin/template/'
PHP = re.compile(r'<\?(?:php|=)(.*?)\?>', re.S)
PARTIALS = {'head-main', 'head', 'head-style', 'body', 'menu', 'vertical-menu',
            'horizontal-menu', 'footer', 'right-sidebar', 'vendor-scripts'}


def category(name):
    prefix = name.split('-')[0]
    return {'apps': 'Ứng dụng', 'auth': 'Xác thực', 'pages': 'Trang tiện ích',
            'ui': 'Thành phần UI', 'form': 'Form', 'tables': 'Bảng dữ liệu',
            'charts': 'Biểu đồ', 'icons': 'Icon', 'maps': 'Bản đồ',
            'extended': 'Tiện ích mở rộng', 'layouts': 'Layout'}.get(prefix, 'Dashboard')


def compile_page(source, admin, language):
    def block(match):
        code = match[1].strip()
        include = re.fullmatch(r"include(?:_once)?\s*\(?\s*['\"]layouts/([\w-]+)\.php['\"]\s*\)?\s*;?", code)
        if include and include[1] in PARTIALS:
            if include[1] == 'head-main':
                return '<!doctype html>\n<html lang="en">'
            return compile_page((admin / 'layouts' / (include[1] + '.php')).read_text(), admin, language)
        echo = re.fullmatch(r'echo\s+\$language\[[\'\"]([^\'\"]+)[\'\"]\]\s*;?', code)
        if echo:
            return html.escape(language[echo[1]])
        return ''

    # Keep the English flag only. Other PHP blocks are intentionally never evaluated.
    source = re.sub(r"<\?php\s*if\s*\(\$lang == '([^']+)'\)\s*\{\s*\?>(.*?)<\?php\s*\}\s*\?>",
                    lambda m: m[2] if m[1] == 'en' else '', source, flags=re.S)
    return PHP.sub(block, source)


def rewrite(source, documentation=False):
    asset_root = '/minia/documentation/assets/' if documentation else '/minia/assets/'
    source = re.sub(r'([\'\"])\.?/?assets/', lambda m: m[1] + asset_root, source)
    suffix = '.html' if documentation else '.php'
    prefix = ROUTE + ('documentation/' if documentation else '')
    source = re.sub(r'([\'\"])([\w-]+)' + re.escape(suffix) + r'([?#][^\'\"]*)?\1',
                    lambda m: m[1] + prefix + m[2] + (m[3] or '') + m[1], source)
    return source


def decorate(source, title):
    banner = ('<aside class="minia-sample-banner" aria-label="Trang mẫu Minia">'
              '<strong>BrandTracker · Thư viện Minia</strong> '
              '<span>Trang mẫu · dữ liệu minh họa</span>'
              '<a href="/#admin">Dashboard quản trị</a>'
              '<a href="/api/admin/template/catalog">Tất cả thành phần</a></aside>')
    source = source.replace('</head>', '<base href="/minia/">\n<link rel="stylesheet" href="/minia/gallery.css">\n'
                            '<script src="/minia/gallery.js" defer></script>\n</head>')
    source = re.sub(r'(<body\b[^>]*>)', lambda m: m[1] + banner, source, count=1)
    assert '<?' not in source, title
    return source


def catalog(entries):
    groups = {}
    for entry in entries:
        groups.setdefault(entry['category'], []).append(entry)
    sections = []
    for group, items in groups.items():
        links = ''.join(f'<a class="card card-body minia-catalog-item" href="{item["url"]}">'
                        f'<i class="bx bx-grid-alt" aria-hidden="true"></i><span>{html.escape(item["title"])}</span>'
                        f'<small>{html.escape(item["id"])}</small></a>' for item in items)
        sections.append(f'<section><h2>{group}</h2><div class="minia-catalog-grid">{links}</div></section>')
    return decorate('''<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Thư viện Minia · BrandTracker</title><link rel="stylesheet" href="/minia/assets/css/bootstrap.min.css">
<link rel="stylesheet" href="/minia/assets/css/icons.min.css"><link rel="stylesheet" href="/minia/assets/css/app.min.css"></head><body>
<main class="container-fluid minia-catalog"><div class="page-title-box"><h1>Thư viện Minia</h1><p>Toàn bộ trang, layout và thành phần của template. Các trang ứng dụng trong thư viện dùng dữ liệu minh họa.</p></div>
<label for="minia-catalog-search" class="form-label">Tìm thành phần</label><input class="form-control mb-4" id="minia-catalog-search" type="search" placeholder="Form, toast, icon, chart, layout…">
<p id="minia-catalog-status" role="status">''' + str(len(entries)) + ' trang mẫu</p>' + ''.join(sections) + '</main></body></html>', 'catalog')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=ROOT / 'Minia_Template')
    args = parser.parse_args()
    admin = args.source / 'Admin'
    assert (admin / 'index.php').is_file(), 'Missing Minia Admin/index.php'
    language = dict(re.findall(r'\$language\[[\'\"]([^\'\"]+)[\'\"]\]\s*=\s*"([^"]*)";',
                               (admin / 'assets/lang/en.php').read_text()))
    PUBLIC.mkdir(parents=True, exist_ok=True)
    PAGES.mkdir(parents=True, exist_ok=True)
    for folder in (PUBLIC / 'assets', PUBLIC / 'documentation', PAGES / 'documentation'):
        if folder.exists():
            shutil.rmtree(folder)
    shutil.copytree(admin / 'assets', PUBLIC / 'assets', ignore=shutil.ignore_patterns('*.php'))
    # Stock helper URLs must remain in the read-only, authorized sample namespace.
    for path in (PUBLIC / 'assets/js').rglob('*.js'):
        path.write_text(rewrite(path.read_text()))
    entries = []
    for path in sorted(admin.glob('*.php')):
        source = compile_page(path.read_text(), admin, language)
        if path.stem == 'logout':
            source = '<!doctype html><html><head><title>Logout sample</title></head><body><main class="container py-5"><h1>Đăng xuất · trang mẫu</h1><p>Mở Tài khoản trong BrandTracker để quản lý phiên đăng nhập.</p></main></body></html>'
        source = rewrite(source)
        if path.stem == 'maps-google':
            # The supplied demo embeds a third-party API key. Keep the widgets and
            # original init asset, and require a project-owned key before activation.
            source = re.sub(r'<script src="https://maps\.google\.com/[^"]+"></script>', '', source)
            source = source.replace('<script src="/minia/assets/js/pages/gmaps.init.js"></script>', '')
            source = re.sub(r'(<div id="(?:gmaps-[^"]+|panorama)" class="[^"]*")></div>',
                            r'\1><p class="alert alert-info m-3">Google Maps cần cấu hình API key của dự án để hiển thị bản đồ.</p></div>', source)
        source = decorate(source, path.name)
        title = re.search(r'<title>([^<]+)', source)
        title = html.unescape(title[1].split('|')[0].strip()) if title else path.stem
        (PAGES / (path.stem + '.html')).write_text(source)
        entries.append({'id': path.stem, 'title': title, 'category': category(path.stem), 'url': ROUTE + path.stem})
    docs = args.source / 'Documentation'
    for path in sorted(docs.rglob('*')):
        if not path.is_file():
            continue
        relative = path.relative_to(docs)
        if path.suffix == '.html':
            out = PAGES / 'documentation' / relative
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(decorate(rewrite(path.read_text(), documentation=True), str(relative)))
        else:
            out = PUBLIC / 'documentation' / relative
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, out)
    # Preserve the template's typeface while serving it locally, including Vietnamese.
    for path in PUBLIC.rglob('*.css'):
        text = path.read_text()
        text = re.sub(r'@import\s+url\([\'"]?https://fonts\.googleapis\.com/[^)]*\);?',
                      '@import url("/minia-fonts/fonts.css");', text)
        path.write_text(text)
    (PAGES / 'catalog.html').write_text(catalog(entries))
    (PUBLIC / 'catalog.json').write_text(json.dumps(entries, ensure_ascii=False, indent=2) + '\n')
    inventory = [{'path': str(p.relative_to(args.source)), 'bytes': p.stat().st_size,
                  'sha256': hashlib.sha256(p.read_bytes()).hexdigest()}
                 for p in sorted(args.source.rglob('*')) if p.is_file()]
    manifest = {'template': 'Minia PHP 2.1.0', 'sourceFiles': len(inventory),
                'sourceBytes': sum(x['bytes'] for x in inventory), 'pages': entries,
                'libraries': sorted(p.name for p in (admin / 'assets/libs').iterdir()),
                'sourceInventory': inventory}
    (PUBLIC / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    print(f'Compiled {len(entries)} pages, {len(manifest["libraries"])} libraries, {len(inventory)} source files')


if __name__ == '__main__':
    main()
