#!/usr/bin/env python3
"""Build the blog and stage only public site files in _site/."""
from pathlib import Path
import shutil
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
subprocess.run([sys.executable, str(root / "_blog" / "build.py")], cwd=root, check=True)
out = root / "_site"
if out.exists():
    shutil.rmtree(out)
out.mkdir()
for name in ("index.html", "404.html", "favicon.ico", "robots.txt", "sitemap.xml"):
    shutil.copy2(root / name, out / name)
for name in ("assets", "blog"):
    shutil.copytree(root / name, out / name, ignore=shutil.ignore_patterns(".DS_Store", "__pycache__", "*.pyc"))
(out / ".nojekyll").touch()
print("Public site staged in _site/ (no source posts, drafts or repository metadata).")
