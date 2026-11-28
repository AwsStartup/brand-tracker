"""Install reviewed immutable public-crawl snapshots in isolated venvs; no Docker."""
import argparse, hashlib, json, pathlib, subprocess, sys, urllib.request
ROOT=pathlib.Path(__file__).resolve().parents[2]
def install(name):
    manifest=json.loads((pathlib.Path(__file__).parent/"upstream-pins.json").read_text())
    pin=manifest["providers"][name];target=ROOT/".local"/"public-crawl"/name;target.mkdir(parents=True,exist_ok=True)
    if sys.version_info<(3,11):raise RuntimeError("Use Python 3.11+ for the reviewed public-crawl profile")
    exe=target/("Scripts/python.exe" if sys.platform=="win32" else "bin/python")
    if not exe.exists():subprocess.run([sys.executable,"-m","venv",str(target)],check=True,timeout=120)
    # Python's bundled ensurepip can lag security fixes. Bootstrap is pinned independently of SDK versions.
    subprocess.run([str(exe),"-m","pip","install","--disable-pip-version-check","pip==26.2"],check=True,timeout=120)
    archive=target/(pin["sha"]+".zip")
    if not archive.exists():
        with urllib.request.urlopen(f"https://codeload.github.com/{pin['repo']}/zip/{pin['sha']}",timeout=60) as response:raw=response.read(50_000_001)
        if len(raw)>50_000_000:raise RuntimeError("Archive too large")
        archive.write_bytes(raw)
    if hashlib.sha256(archive.read_bytes()).hexdigest()!=pin["archiveSha256"]:raise RuntimeError("Snapshot checksum mismatch")
    lock=pathlib.Path(__file__).parent/"locks"/(name+".windows-py312.txt")
    args=[str(exe),"-m","pip","install","--disable-pip-version-check"]
    if sys.platform=="win32" and sys.version_info[:2]==(3,12) and lock.exists():args.extend(["-c",str(lock)])
    subprocess.run([*args,str(archive)],check=True,timeout=300,cwd=ROOT)
    subprocess.run([str(exe),"-m","pip","check"],check=True,timeout=60)
    resolved=subprocess.check_output([str(exe),"-m","pip","freeze"],text=True)
    (target/"requirements.resolved.txt").write_text(resolved,encoding="utf-8")
    (target/"installed-snapshot.json").write_text(json.dumps(pin,indent=2),encoding="utf-8")
    print(json.dumps({"provider":name,"installed":True,"liveVerified":False}))
if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--provider",choices=["all","ddgs","yt-dlp","youtube-comments"],default="all");args=parser.parse_args()
    for name in (["ddgs","yt-dlp","youtube-comments"] if args.provider=="all" else [args.provider]):install(name)
