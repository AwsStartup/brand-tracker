"""Export all 175 numbered Demo 10 HTML widget markups from template-dashboard/demo10/dist into JSON."""

import json
import re
from pathlib import Path
from lxml import html

ROOT = Path(__file__).resolve().parents[3]
DIST = ROOT / "template-dashboard/demo10/dist"
INV = Path(__file__).with_name("widgets.json")
OUT = ROOT / "frontend/public/assets/demo10-widgets.json"
MARKER = re.compile(r"^begin::([a-z]+) widget\s+(\d+)$", re.I)


def main() -> None:
    inv = json.loads(INV.read_text(encoding="utf-8"))
    cache: dict[str, list[str]] = {}
    widgets = []
    for w in inv["widgets"]:
        use = w["uses"][0]
        rel = use["file"]
        if rel not in cache:
            tree = html.parse(str(DIST / rel), parser=html.HTMLParser(encoding="utf-8"))
            nodes = []
            for comment in tree.xpath("//comment()"):
                if MARKER.fullmatch(comment.text.strip()):
                    nxt = comment.getnext()
                    while nxt is not None and not isinstance(nxt.tag, str):
                        nxt = nxt.getnext()
                    if nxt is not None:
                        nodes.append(html.tostring(nxt, encoding="unicode"))
            cache[rel] = nodes
        snippet = cache[rel][use["ordinal"]]
        snippet = (
            snippet.replace("../../demo10/dist/", "/")
            .replace('src="assets/', 'src="/assets/')
            .replace('href="assets/', 'href="/assets/')
            .replace("url(assets/", "url(/assets/")
            .replace("url('assets/", "url('/assets/")
            .replace('url("assets/', 'url("/assets/')
        )
        widgets.append(
            {
                "key": w["key"],
                "family": w["family"],
                "label": w["label"],
                "title": w["title"],
                "target": w["target"],
                "sourceFile": rel,
                "line": use["line"],
                "usesCount": len(w["uses"]),
                "html": snippet,
            }
        )
    OUT.write_text(
        json.dumps({"count": len(widgets), "widgets": widgets}, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"Exported {len(widgets)} widgets ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
