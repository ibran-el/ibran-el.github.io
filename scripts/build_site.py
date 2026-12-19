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

# Homepage preview uses actual published posts, never placeholder articles.
import html
import re
import xml.etree.ElementTree as ET
from urllib.parse import urlparse
ns = {"a": "http://www.w3.org/2005/Atom"}
feed = ET.parse(out / "blog" / "feed.xml").getroot()
entries = feed.findall("a:entry", ns)[:3]
rows = []
for entry in entries:
    title = entry.findtext("a:title", default="", namespaces=ns)
    url = urlparse(entry.find("a:link", ns).get("href", "")).path
    date = entry.findtext("a:published", default="", namespaces=ns)[:10]
    if not date:
        date = entry.findtext("a:updated", default="", namespaces=ns)[:10]
    rows.append(f'<li><a href="{html.escape(url, quote=True)}">{html.escape(title)}</a><time>{html.escape(date)}</time></li>')
fragment = '<ul>' + ''.join(rows) + '</ul>' if rows else '<p>Nothing here yet.</p>'
home = out / "index.html"
source = home.read_text(encoding="utf-8")
home.write_text(re.sub(r"<!-- recent-posts:start -->.*?<!-- recent-posts:end -->", lambda _: "<!-- recent-posts:start -->" + fragment + "<!-- recent-posts:end -->", source, flags=re.S), encoding="utf-8")
