#!/usr/bin/env python3
"""One-click pipeline: unit tests -> (browser tests) -> secret scan -> zip + SHA-256 -> report.
Usage: python3 scripts/automate.py [--skip-browser]"""
import hashlib, pathlib, re, subprocess, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
skip_browser = "--skip-browser" in sys.argv
results = []

def run(name, cmd):
    print(f"\n== {name} ==")
    r = subprocess.run(cmd, cwd=ROOT, shell=True)
    results.append((name, r.returncode == 0))
    return r.returncode == 0

ok = run("unit tests", "node tests/run-tests.js")
if not skip_browser:
    ok = run("browser tests + screenshots", "python3 tests/browser_test.py") and ok

print("\n== secret scan ==")
patterns = [r"sk-[A-Za-z0-9]{20,}", r"ghp_[A-Za-z0-9]{20,}", r"github_pat_[A-Za-z0-9_]{20,}",
            r"AKIA[0-9A-Z]{16}", r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
            r"(?i)(api[_-]?key|password|secret)\s*[:=]\s*['\"][^'\"]{8,}['\"]"]
hits = []
for f in ROOT.rglob("*"):
    if f.is_file() and f.suffix.lower() in {".html", ".js", ".py", ".md", ".json", ".yml", ".webmanifest"}:
        text = f.read_text(encoding="utf-8", errors="ignore")
        for pat in patterns:
            if re.search(pat, text):
                hits.append(f"{f.relative_to(ROOT)}: {pat}")
print("clean" if not hits else "\n".join(hits))
results.append(("secret scan", not hits))
ok = ok and not hits

print("\n== package ==")
zip_path = ROOT.parent / "your_files" / "ElderMedicationCard.zip"
zip_path.parent.mkdir(parents=True, exist_ok=True)
include = ["index.html", "README.md", "README.zh-CN.md", "README.en.md", "產品比較.md",
           "測試報告.md", "CHANGELOG.md", "manifest.webmanifest"]
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
    for name in include:
        z.write(ROOT / name, f"ElderMedicationCard/{name}")
    for sub in ("assets", "screenshots"):
        for f in sorted((ROOT / sub).glob("*")):
            if f.is_file():
                z.write(f, f"ElderMedicationCard/{sub}/{f.name}")
sha = hashlib.sha256(zip_path.read_bytes()).hexdigest()
(zip_path.with_suffix(".zip.sha256")).write_text(f"{sha}  {zip_path.name}\n")
print(f"{zip_path}  sha256={sha[:16]}…  {zip_path.stat().st_size} bytes")
results.append(("package zip + sha256", True))

print("\n== summary ==")
for name, passed in results:
    print(("PASS " if passed else "FAIL ") + name)
sys.exit(0 if ok else 1)
