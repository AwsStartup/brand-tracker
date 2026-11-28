"""Build an offline review and a Figma Desktop development plugin from local, licensed assets."""
import base64
import json
import shutil
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "artifacts/metronic-design"
PLUGIN = OUT / "figma"
PLUGIN.mkdir(exist_ok=True)
entries = json.loads((OUT / "rendered.json").read_text(encoding="utf8"))
inventory = json.loads((HERE / "widgets.json").read_text(encoding="utf8"))
assert [r["key"] for r in entries] == [r["key"] for r in inventory["widgets"]]
shutil.copyfile(HERE / "preview.html", OUT / "index.html")
shutil.copyfile(HERE / "screens.js", OUT / "screens.js")
(OUT / "catalog.js").write_text("const catalog=" + json.dumps(entries, ensure_ascii=False), encoding="utf8")
book = []
for row in entries:
    png = (OUT / row["filename"]).read_bytes()
    assert png.startswith(b"\x89PNG") and len(png) > 150
    book.append(dict(row, image=base64.b64encode(png).decode("ascii")))
js = (HERE / "screens.js").read_text(encoding="utf8") + "\nconst widgetBook=" + json.dumps(book) + ";\n" + (HERE / "figma.js").read_text(encoding="utf8")
(PLUGIN / "code.js").write_text(js, encoding="utf8")
manifest = dict(name="BrandTracker · Metronic Demo 10", id="1680298047432901628", api="1.0.0", main="code.js", editorType=["figma"], documentAccess="dynamic-page", networkAccess={"allowedDomains":["none"]})
(PLUGIN / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf8")
with zipfile.ZipFile(OUT / "BrandTracker-Metronic.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for path in [PLUGIN/"manifest.json", PLUGIN/"code.js", OUT/"index.html", OUT/"screens.js", OUT/"catalog.js", *(OUT/"widgets").glob("*.png")]:
        z.write(path, path.relative_to(OUT))
    z.write(ROOT/"docs/design/brandtracker-metronic-demo10.vi.md", "QUY-CHUAN.md")
    z.write(ROOT/"docs/plans/brandtracker-metronic-carbon.vi.md", "GEMINI.md")
    z.writestr("HUONG-DAN.txt","Tạo project BrandTracker Metronic trong Figma, thêm file Design trống. Trong Figma Desktop chọn Plugins > Development > Import plugin from manifest, chọn figma/manifest.json, rồi chạy BrandTracker · Metronic Demo 10. Xem quy chuẩn tại trang 01. Mở index.html để xem trước offline. Widget gốc của Keenthemes Metronic 8.2.0; lưu hành nội bộ theo license template.\n")
