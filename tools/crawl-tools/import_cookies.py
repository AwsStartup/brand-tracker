"""Import an operator-exported cookie file; never read browser credential stores."""
import argparse
import http.cookiejar
import json
import os
import pathlib
import time


def read_cookies(path, source):
    raw = pathlib.Path(path).read_text(encoding="utf-8-sig")
    if len(raw) > 1_000_000:
        raise ValueError("Cookie file too large")
    if raw.lstrip().startswith(("{", "[")):
        data = json.loads(raw)
        rows = data.get("cookies", []) if isinstance(data, dict) else data
    else:
        jar = http.cookiejar.MozillaCookieJar(str(path))
        jar.load(ignore_discard=True, ignore_expires=True)
        rows = [{"name": c.name, "value": c.value, "domain": c.domain, "path": c.path, "expires": c.expires or -1,
                 "secure": c.secure, "httpOnly": c.has_nonstandard_attr("HttpOnly")} for c in jar]
    domains = {source + ".com", "www." + source + ".com"}
    if source == "facebook":
        domains.add("m.facebook.com")
    if source == "threads":
        domains.update({"threads.net", "www.threads.net"})
    result = []
    for row in rows:
        if row.get("domain", "").lstrip(".") not in domains:
            continue
        expiry = row.get("expires", row.get("expirationDate", -1))
        if expiry and expiry != -1 and expiry <= time.time():
            continue
        if not isinstance(row.get("name"), str) or not isinstance(row.get("value"), str):
            raise ValueError("Invalid cookie format")
        result.append({"name": row["name"], "value": row["value"], "domain": row["domain"], "path": row.get("path", "/"),
                       "expires": expiry or -1, "httpOnly": bool(row.get("httpOnly")), "secure": True,
                       "sameSite": row.get("sameSite") if row.get("sameSite") in ("Strict", "Lax", "None") else "Lax"})
    if not result or len(result) > 1000:
        raise ValueError("No valid cookies for selected source")
    return result


def private_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    with os.fdopen(os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as stream:
        json.dump(data, stream, ensure_ascii=True)
    os.replace(temporary, path)


def import_cookies(path, source, root):
    rows = read_cookies(path, source)
    secret = root / ".secrets" / "crawl-tools.json"
    cfg = json.loads(secret.read_text(encoding="utf-8-sig")) if secret.exists() else json.loads((root / "tools/crawl-tools/config.example.json").read_text())
    # The native adapters and browser search share this existing storageState contract.
    private_json(root / ".secrets" / "native-search" / (source + ".json"), {"cookies": rows, "origins": []})
    if source == "facebook":
        cookie_file = root / ".secrets" / "facebook-gql.cookies.json"
        private_json(cookie_file, rows)
        cfg["facebook-gql"] = {"cookiesFile": str(cookie_file), "stateFile": str(root / ".secrets" / "facebook-gql.state.json")}
    if source == "tiktok":
        cfg["tiktok-api"]["cookiesFile"] = str(root / ".secrets" / "native-search" / "tiktok.json")
        token = next((c["value"] for c in rows if c["name"] == "msToken" and c["value"]), None)
        if token:
            cfg["tiktok-api"]["msToken"] = token
    private_json(secret, cfg)
    return {"source": source, "imported": True, "liveVerified": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", choices=["facebook", "tiktok", "threads", "reddit"], required=True)
    parser.add_argument("--cookies", type=pathlib.Path, required=True)
    args = parser.parse_args()
    try:
        print(json.dumps(import_cookies(args.cookies, args.source, pathlib.Path(__file__).resolve().parents[2])))
    except Exception:
        raise SystemExit("Cookie import failed. Check file format, source domain and expiry; secret values were not logged.")
