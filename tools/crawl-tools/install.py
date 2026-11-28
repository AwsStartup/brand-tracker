"""Install immutable upstream snapshots in independent local venvs (no Docker)."""
import argparse
import hashlib
import json
import pathlib
import subprocess
import sys
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[2]


def run(args, timeout=300):
    subprocess.run([str(a) for a in args], check=True, timeout=timeout, cwd=ROOT)


def install(provider, browsers=False):
    manifest = json.loads((pathlib.Path(__file__).parent / "upstream-pins.json").read_text())
    pin = manifest["providers"][provider]
    target = ROOT / ".local" / "crawl-tools" / provider
    target.mkdir(parents=True, exist_ok=True)
    python = target / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    if not python.exists():
        run([sys.executable, "-m", "venv", target])
    lockfile = pathlib.Path(__file__).parent / "locks" / (provider + ".windows-py310.txt")
    constraints = ["-c", lockfile] if sys.platform == "win32" and sys.version_info[:2] == (3, 10) and lockfile.exists() else []
    if provider == "evil0ctal":
        run([python, "-m", "pip", "install", *constraints, "httpx==0.28.1"])
    else:
        archive = target / (pin["sha"] + ".zip")
        if not archive.exists():
            with urllib.request.urlopen(f"https://codeload.github.com/{pin['repo']}/zip/{pin['sha']}", timeout=60) as result:
                raw = result.read(50_000_001)
            if len(raw) > 50_000_000:
                raise RuntimeError("Upstream archive too large")
            archive.write_bytes(raw)
        if pin.get("archiveSha256") != hashlib.sha256(archive.read_bytes()).hexdigest():
            raise RuntimeError("Upstream archive checksum mismatch; no packages installed")
        # Pin is immutable; retain archive digest and full resolved dependency lock for operator review.
        with zipfile.ZipFile(archive) as bundle:
            if bundle.testzip() is not None:
                raise RuntimeError("Invalid upstream archive")
        run([python, "-m", "pip", "install", "--disable-pip-version-check", *constraints, archive])
        (target / "installed-snapshot.json").write_text(json.dumps({**pin, "archiveSha256": hashlib.sha256(archive.read_bytes()).hexdigest()}, indent=2))
    lock = subprocess.check_output([str(python), "-m", "pip", "freeze"], text=True)
    (target / "requirements.resolved.txt").write_text(lock, encoding="utf-8")
    if provider == "tiktok-api" and browsers:
        run([python, "-m", "playwright", "install", "chromium"])
    run([python, "-m", "pip", "check"])
    print(json.dumps({"provider": provider, "installed": True}), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--provider", choices=["all", "facebook-gql", "tiktok-api", "asyncpraw", "evil0ctal"], default="all")
    parser.add_argument("--browsers", action="store_true")
    args = parser.parse_args()
    for name in ([args.provider] if args.provider != "all" else ["facebook-gql", "tiktok-api", "asyncpraw", "evil0ctal"]):
        install(name, args.browsers)
