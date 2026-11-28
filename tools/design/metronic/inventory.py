"""Index the shipped Demo 10 HTML, including classic and dashboard widget variants."""

import json
import re
from collections import defaultdict
from pathlib import Path

from lxml import etree, html


ROOT = Path(__file__).resolve().parents[3]
DIST = ROOT / "template-dashboard/demo10/dist"
OUT = Path(__file__).with_name("widgets.json")
MARKER = re.compile(r"^begin::([a-z]+) widget\s+(\d+)$", re.I)
ID = re.compile(r"^kt_([a-z]+)_widgets?_(\d+)(?:_|$)")
DESTINATIONS = {
    "calendar": "CRM · lịch hạn hành động", "card": "Tổng quan · chỉ số",
    "chart": "Phân tích · xu hướng và phân bố", "engage": "Thương hiệu · bắt đầu theo dõi",
    "feed": "Phản hồi · nguồn và ngữ cảnh", "form": "Thu thập · nhập nguồn",
    "list": "Tổng quan · việc cần chú ý", "map": "Nâng cao · địa bàn có dữ liệu",
    "mixed": "Tổng quan · chỉ số kèm diễn biến", "player": "Phản hồi · nghe trích đoạn nguồn",
    "slider": "Thương hiệu · chuyển hồ sơ", "social": "Phản hồi · bài và hội thoại",
    "statistic": "Tổng quan · chỉ số theo kỳ", "table": "Thu thập · bảng nguồn và lượt chạy",
    "timeline": "CRM · lịch sử xử lý", "video": "Phản hồi · xem ngữ cảnh nguồn",
}


def extract():
    variants = {}
    unmarked = []
    files = sorted(DIST.rglob("*.html"))
    for path in files:
        rel = path.relative_to(DIST).as_posix()
        tree = html.parse(str(path), parser=html.HTMLParser(encoding="utf-8"))
        owned = set()
        ordinal = 0
        for comment in tree.xpath("//comment()"):
            match = MARKER.fullmatch(comment.text.strip())
            if not match:
                continue
            index = ordinal
            ordinal += 1
            root = comment.getnext()
            while root is not None and not isinstance(root.tag, str):
                root = root.getnext()
            if root is None:
                raise ValueError((rel, index))
            raw, number = match.groups()
            family = raw.lower().rstrip("s")
            ids = [v for v in root.xpath("descendant-or-self::*[@id]/@id") if ID.match(v)]
            owned.update(ids)
            headings = root.xpath("(.//h2|.//h3|.//h4|.//*[contains(concat(' ',normalize-space(@class),' '),' card-label ')])[1]")
            title = " ".join(headings[0].text_content().split())[:110] if headings else ""
            # Tabs and chart implementation IDs separate classic and modern widgets
            # even where the theme has pasted the same numbered HTML comment twice.
            key = (family, number, ids[0] if ids else "", title)
            if key not in variants:
                variants[key] = dict(family=family, label=match.group(0)[7:], title=title,
                                     anchors=ids, target=DESTINATIONS[family], uses=[])
            variants[key]["uses"].append(dict(file=rel, line=comment.sourceline, ordinal=index))
        anchors = tree.xpath("//*[@id]/@id")
        for anchor in sorted(set(anchors) - owned):
            if ID.match(anchor):
                unmarked.append(dict(file=rel, anchor=anchor))
    entries = sorted(variants.values(), key=lambda v: (v["family"], int(v["label"].split()[-1]), v["title"]))
    for index, entry in enumerate(entries, 1):
        entry["key"] = f"M{index:03}"
    return dict(htmlFiles=len(files), widgets=entries, extraAnchors=unmarked)


if __name__ == "__main__":
    data = extract()
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(data["htmlFiles"], len(data["widgets"]), sum(len(x["uses"]) for x in data["widgets"]), len(data["extraAnchors"]))
