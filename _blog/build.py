#!/usr/bin/env python3
"""
Builds the blog from Markdown files. No libraries, just Python 3.

    python3 _blog/build.py            build everything
    python3 _blog/build.py new "Title" [--tags diary]
                                      start a new post in _blog/posts/

Each post is a Markdown file in _blog/posts/ that starts with a few lines of settings:

    ---
    title: A title
    date: 2026-12-14
    summary: One line shown in the list (optional, the first paragraph is used if left out)
    tags: diary, notes          (optional)
    draft: true                 (optional, the post is not built at all)
    unlisted: true              (optional, built, but not listed, not in the feed, hidden from search engines)
    ---

The build writes plain files that GitHub Pages serves as they are:

    blog/index.html               the list of posts
    blog/<name>/index.html        one page per post
    blog/tag/<tag>/index.html     the list for one tag (only when there are two or more tags)
    blog/feed.xml                 the feed
    sitemap.xml                   for search engines

Files whose names start with an underscore (like _example.md) are notes, not posts.
Anything under _blog/ is not published as a page, but it is still readable in the public GitHub repository.
"""

import argparse
import datetime
import html
import re
import shutil
import sys
from pathlib import Path

# ---------------------------------------------------------------------------
# Settings. If the site moves to its own domain, change SITE and run the build again.
# ---------------------------------------------------------------------------
SITE = "https://ibran-el.github.io"
AUTHOR = "Nicholaus Ladislaus"
BLOG_TITLE = "Blog"
BLOG_INTRO = "Occasional thoughts on things I find interesting enough to write about."
BLOG_DESCRIPTION = "Writing and diary entries by Nicholaus Ladislaus."
MARKER = "<!-- built by _blog/build.py, edit the Markdown in _blog/posts instead -->"
RESERVED = {"tag", "img", "feed"}

MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
          "September", "October", "November", "December"]


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------
def esc(s):
    return html.escape(s, quote=False)


def esc_attr(s):
    return html.escape(s, quote=True)


def slugify(s):
    s = re.sub(r"<[^>]+>", "", s).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s or "post"


def long_date(d):
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}"


def short_date(d):
    return f"{d.day} {MONTHS[d.month - 1][:3]}"


def strip_tags(h):
    return html.unescape(re.sub(r"<[^>]+>", "", h))


# ---------------------------------------------------------------------------
# Markdown. Covers what a blog needs: headings, paragraphs, emphasis, links, images, lists,
# nested lists, task lists, quotes, code, tables, rules and raw HTML for anything else.
# ---------------------------------------------------------------------------
BLOCK_HTML = {
    "div", "figure", "figcaption", "details", "summary", "iframe", "video", "audio", "table",
    "pre", "section", "aside", "blockquote", "p", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6",
    "hr", "picture", "center", "dl", "nav", "article",
}
LIST_RE = re.compile(r"^(\s*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$")
HR_RE = re.compile(r"^\s{0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$")
FENCE_RE = re.compile(r"^(\s*)(`{3,}|~{3,})\s*([\w+#.-]*)\s*$")
HEAD_RE = re.compile(r"^\s{0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$")
RAW_RE = re.compile(r"^\s*<(/?)([A-Za-z][\w-]*)")
TABLE_SEP_RE = re.compile(r"^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$")


def inline(text):
    """Turn the inside of a paragraph, heading or table cell into HTML."""
    stash = []

    def keep(h):
        stash.append(h)
        return "\x00%d\x00" % (len(stash) - 1)

    # A line that ends with two spaces or a backslash is a line break
    text = re.sub(r"(?: {2,}|\\)\n", lambda m: keep("<br>\n"), text)
    # Backslash escapes
    text = re.sub(r"\\([\\`*_{}\[\]()#+\-.!~|<>$])", lambda m: keep(esc(m.group(1))), text)
    # Code spans
    text = re.sub(r"(`+)(.+?)\1", lambda m: keep("<code>" + esc(m.group(2).strip()) + "</code>"), text)
    # <https://...> links
    text = re.sub(r"<(https?://[^>\s]+)>",
                  lambda m: keep('<a href="%s">%s</a>' % (esc_attr(m.group(1)), esc(m.group(1)))), text)
    # Images
    def image(m):
        alt, src, title = m.group(1), m.group(2), m.group(3)
        t = ' title="%s"' % esc_attr(title) if title else ""
        return keep('<img src="%s" alt="%s"%s loading="lazy" decoding="async">' % (esc_attr(src), esc_attr(alt), t))
    text = re.sub(r'!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)', image, text)
    # Links: keep the text in the stream so emphasis inside it still works
    def link(m):
        label, href, title = m.group(1), m.group(2), m.group(3)
        t = ' title="%s"' % esc_attr(title) if title else ""
        return keep('<a href="%s"%s>' % (esc_attr(href), t)) + label + keep("</a>")
    text = re.sub(r'\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)', link, text)
    # Raw inline HTML such as <sup>, <kbd>, <br>, <span class="x">
    text = re.sub(r"</?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?/?>", lambda m: keep(m.group(0)), text)
    # Bare web addresses
    text = re.sub(r"(?<![\w\"'=/>])(https?://[^\s<>\x00]+[^\s<>\x00.,;:!?)\]'\"])",
                  lambda m: keep('<a href="%s">%s</a>' % (esc_attr(m.group(1)), esc(m.group(1)))), text)

    text = esc(text)
    text = re.sub(r"&amp;(#?\w+;)", r"&\1", text)  # keep entities such as &nbsp; and &#8212;

    text = re.sub(r"\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*", r"<strong><em>\1</em></strong>", text, flags=re.S)
    text = re.sub(r"\*\*(?=\S)(.+?)(?<=\S)\*\*", r"<strong>\1</strong>", text, flags=re.S)
    text = re.sub(r"(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)", r"<strong>\1</strong>", text, flags=re.S)
    text = re.sub(r"\*(?=[^\s*])(.+?)(?<=[^\s*])\*", r"<em>\1</em>", text, flags=re.S)
    text = re.sub(r"(?<!\w)_(?=[^\s_])(.+?)(?<=[^\s_])_(?!\w)", r"<em>\1</em>", text, flags=re.S)
    text = re.sub(r"~~(?=\S)(.+?)(?<=\S)~~", r"<del>\1</del>", text, flags=re.S)

    return re.sub(r"\x00(\d+)\x00", lambda m: stash[int(m.group(1))], text)


def starts_block(line):
    """True if this line begins something other than a plain paragraph."""
    if not line.strip():
        return True
    if HEAD_RE.match(line) or HR_RE.match(line) or FENCE_RE.match(line):
        return True
    if re.match(r"^\s{0,3}>", line):
        return True
    m = LIST_RE.match(line)
    if m and len(m.group(1)) < 4 and not (m.group(2)[0].isdigit() and not m.group(2).startswith("1")):
        return True
    r = RAW_RE.match(line)
    return bool(r and r.group(2).lower() in BLOCK_HTML)


def split_row(line):
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|") and not line.endswith("\\|"):
        line = line[:-1]
    return [c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", line)]


def render(lines, ids):
    """Render a list of lines (already split) to HTML."""
    out = []
    i, n = 0, len(lines)
    while i < n:
        line = lines[i]
        if not line.strip():
            i += 1
            continue

        # Fenced code
        m = FENCE_RE.match(line)
        if m:
            indent, fence, lang = len(m.group(1)), m.group(2), m.group(3)
            i += 1
            body = []
            while i < n and not re.match(r"^\s*" + re.escape(fence[0]) + "{%d,}\\s*$" % len(fence), lines[i]):
                body.append(lines[i][indent:] if lines[i][:indent].strip() == "" else lines[i])
                i += 1
            i += 1
            cls = ' class="language-%s"' % esc_attr(lang) if lang else ""
            out.append("<pre><code%s>%s</code></pre>" % (cls, esc("\n".join(body))))
            continue

        # Heading. The page title is the h1, so "#" and "##" both become h2.
        m = HEAD_RE.match(line)
        if m:
            level = max(2, len(m.group(1)))
            text = m.group(2)
            base = slugify(text)
            hid, k = base, 2
            while hid in ids:
                hid = "%s-%d" % (base, k)
                k += 1
            ids.add(hid)
            out.append('<h%d id="%s">%s</h%d>' % (level, hid, inline(text), level))
            i += 1
            continue

        if HR_RE.match(line):
            out.append("<hr>")
            i += 1
            continue

        # Blockquote
        if re.match(r"^\s{0,3}>", line):
            quote = []
            while i < n and re.match(r"^\s{0,3}>", lines[i]):
                quote.append(re.sub(r"^\s{0,3}>[ ]?", "", lines[i]))
                i += 1
            out.append("<blockquote>\n%s\n</blockquote>" % render(quote, ids))
            continue

        # Table
        if "|" in line and i + 1 < n and "|" in lines[i + 1] and TABLE_SEP_RE.match(lines[i + 1]):
            head = split_row(line)
            aligns = []
            for c in split_row(lines[i + 1]):
                aligns.append("center" if c.startswith(":") and c.endswith(":") else
                              "right" if c.endswith(":") else "left" if c.startswith(":") else "")
            i += 2
            rows = []
            while i < n and lines[i].strip() and "|" in lines[i]:
                rows.append(split_row(lines[i]))
                i += 1

            def cell(tag, text, k):
                a = ' style="text-align:%s"' % aligns[k] if k < len(aligns) and aligns[k] else ""
                return "<%s%s>%s</%s>" % (tag, a, inline(text), tag)
            t = ["<div class=\"table-wrap\"><table>", "<thead><tr>" + "".join(cell("th", c, k) for k, c in enumerate(head)) + "</tr></thead>"]
            if rows:
                t.append("<tbody>")
                for r in rows:
                    t.append("<tr>" + "".join(cell("td", c, k) for k, c in enumerate(r)) + "</tr>")
                t.append("</tbody>")
            t.append("</table></div>")
            out.append("\n".join(t))
            continue

        # List
        m = LIST_RE.match(line)
        if m and len(m.group(1)) < 4:
            html_list, i = parse_list(lines, i, ids)
            out.append(html_list)
            continue

        # Raw HTML block, up to the next blank line
        r = RAW_RE.match(line)
        if r and r.group(2).lower() in BLOCK_HTML:
            raw = []
            while i < n and lines[i].strip():
                raw.append(lines[i])
                i += 1
            out.append("\n".join(raw))
            continue

        # Paragraph
        para = [line]
        i += 1
        while i < n and not starts_block(lines[i]):
            para.append(lines[i])
            i += 1
        h = inline("\n".join(para).strip())
        if re.fullmatch(r"<img [^>]*>", h):
            title = re.search(r' title="([^"]*)"', h)
            cap = "<figcaption>%s</figcaption>" % title.group(1) if title else ""
            out.append("<figure>%s%s</figure>" % (re.sub(r' title="[^"]*"', "", h), cap))
        else:
            out.append("<p>%s</p>" % h)
    return "\n".join(out)


def parse_list(lines, i, ids):
    n = len(lines)
    m = LIST_RE.match(lines[i])
    base = len(m.group(1))
    ordered = m.group(2)[0].isdigit()
    start = int(re.match(r"\d+", m.group(2)).group()) if ordered else None
    items = []
    loose = False
    while i < n:
        m = LIST_RE.match(lines[i])
        if not m or abs(len(m.group(1)) - base) > 1 or (m.group(2)[0].isdigit() != ordered):
            break
        content_indent = len(m.group(1)) + len(m.group(2)) + 1
        first = m.group(3)
        item = [first]
        i += 1
        saw_blank = False
        while i < n:
            nxt = lines[i]
            if not nxt.strip():
                # A blank line only belongs to this item if an indented line follows
                j = i
                while j < n and not lines[j].strip():
                    j += 1
                if j < n and (len(lines[j]) - len(lines[j].lstrip())) >= content_indent:
                    item.extend([""] * (j - i))
                    i = j
                    saw_blank = True
                    continue
                break
            indent = len(nxt) - len(nxt.lstrip())
            if indent >= content_indent:
                item.append(nxt[content_indent:])
                i += 1
            elif LIST_RE.match(nxt) and indent < content_indent:
                break  # the next item, or the end of this list
            elif not saw_blank and not starts_block(nxt):
                item.append(nxt.lstrip())  # a line that continues the paragraph
                i += 1
            else:
                break
        # Blank line(s) between this item and the next one make the list loose
        if i < n and not lines[i].strip():
            j = i
            while j < n and not lines[j].strip():
                j += 1
            if j < n:
                m2 = LIST_RE.match(lines[j])
                if m2 and abs(len(m2.group(1)) - base) <= 1 and m2.group(2)[0].isdigit() == ordered:
                    loose = True
                    i = j
        if saw_blank:
            loose = True
        items.append(item)
    tag = "ol" if ordered else "ul"
    attr = ' start="%d"' % start if ordered and start not in (None, 1) else ""
    body = []
    for item in items:
        task = re.match(r"^\[( |x|X)\][ \t]+", item[0])
        prefix = ""
        if task:
            item[0] = item[0][task.end():]
            prefix = '<input type="checkbox" disabled%s> ' % (" checked" if task.group(1) != " " else "")
        inner = render(item, ids)
        if not loose:
            inner = re.sub(r"^<p>(.*?)</p>", r"\1", inner, count=1, flags=re.S)
        body.append("<li>%s%s</li>" % (prefix, inner))
    return "<%s%s>\n%s\n</%s>" % (tag, attr, "\n".join(body), tag), i


def markdown(text):
    lines = text.replace("\r\n", "\n").replace("\r", "\n").replace("\t", "    ").split("\n")
    return render(lines, set())


# ---------------------------------------------------------------------------
# Posts
# ---------------------------------------------------------------------------
class Post:
    pass


def read_post(path):
    raw = path.read_text(encoding="utf-8")
    m = re.match(r"^---[ \t]*\n(.*?)\n---[ \t]*(?:\n(.*))?$", raw, re.S)
    if not m:
        sys.exit("%s: the file must start with a block of settings between two lines of ---" % path.name)
    meta = {}
    for line in m.group(1).split("\n"):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        kv = re.match(r"^([A-Za-z_]+)[ \t]*:[ \t]*(.*)$", line)
        if not kv:
            sys.exit("%s: can't read this settings line: %s" % (path.name, line))
        v = kv.group(2).strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
            v = v[1:-1]
        meta[kv.group(1).lower()] = v

    p = Post()
    p.name = slugify(path.stem) if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", path.stem) else path.stem
    if p.name in RESERVED:
        sys.exit("%s: the name '%s' is reserved, rename the file" % (path.name, p.name))
    p.title = meta.get("title", "").strip()
    if not p.title:
        sys.exit("%s: add a title: line to the settings" % path.name)
    try:
        p.date = datetime.date.fromisoformat(meta.get("date", ""))
    except ValueError:
        sys.exit("%s: add a date: line written like 2026-12-14" % path.name)
    p.updated = None
    if meta.get("updated"):
        try:
            p.updated = datetime.date.fromisoformat(meta["updated"])
        except ValueError:
            sys.exit("%s: updated: must be written like 2026-12-14" % path.name)
    p.tags = [t.strip() for t in meta.get("tags", "").split(",") if t.strip()]
    p.draft = meta.get("draft", "").lower() in ("true", "yes", "1")
    p.unlisted = meta.get("unlisted", "").lower() in ("true", "yes", "1")
    p.body = markdown(m.group(2) or "")
    plain = strip_tags(p.body)
    p.minutes = max(1, round(len(plain.split()) / 220))
    summary = meta.get("summary", "").strip()
    if not summary:
        first = re.search(r"<p>(.*?)</p>", p.body, re.S)
        summary = re.sub(r"\s+", " ", strip_tags(first.group(1))) if first else ""
        if len(summary) > 170:
            summary = summary[:170].rsplit(" ", 1)[0].rstrip(".,;:") + "..."
    p.summary = summary
    p.url = "/blog/%s/" % p.name
    return p


# ---------------------------------------------------------------------------
# Page templates
# ---------------------------------------------------------------------------
def nav(current):
    cur = ' aria-current="page"' if current else ""
    return f"""  <header class="top study-top"><div class="wrap top-inner"><button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-nav"><span aria-hidden="true">☰</span> Menu</button><span class="mobile-brand">Nicholaus</span><nav id="primary-nav" aria-label="Main"><a href="/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10"/></svg><span>Home</span></a><a href="/#work"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 17l9 5 9-5"/></svg><span>Projects</span></a><a href="/#research"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6C8 3 4 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-2-1-6-1-10 2Zm0 0v15"/></svg><span>Research</span></a><a href="/#art"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v16H3zM3 16l5-5 4 4 4-6 5 6M8 8h.01"/></svg><span>Art</span></a><a href="/blog/"{cur}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h13l3 3v15H4zM8 9h8M8 13h8M8 17h5"/></svg><span>Blog</span></a><a href="/#contact"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5h20v14H2zM2 6l10 7 10-7"/></svg><span>Contact</span></a><a href="/#background"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM3 22v-3a9 9 0 0 1 18 0v3"/></svg><span>About</span></a></nav><button type="button" class="theme-switch" data-theme-toggle aria-label="Switch to day mode" aria-pressed="false"><span aria-hidden="true" class="theme-icon">☾</span><span class="theme-label">Night</span></button></div></header>"""


def page(title, description, path, main, *, current_nav=False, noindex=False, kind="website", published=None):
    canonical = SITE + path
    robots = '  <meta name="robots" content="noindex">\n' if noindex else ""
    art = ""
    if kind == "article" and published:
        art = '  <meta property="article:published_time" content="%s">\n' % published.isoformat()
    year = datetime.date.today().year
    return f"""<!doctype html>
{MARKER}
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{esc(title)}</title>
  <meta name="description" content="{esc_attr(description)}">
{robots}  <meta name="theme-color" content="#151e27">
  <meta property="og:type" content="{kind}">
  <meta property="og:title" content="{esc_attr(title)}">
  <meta property="og:description" content="{esc_attr(description)}">
  <meta property="og:url" content="{canonical}">
{art}  <link rel="canonical" href="{canonical}">
  <link rel="alternate" type="application/atom+xml" title="{esc_attr(AUTHOR)}" href="/blog/feed.xml">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
  <link rel="preload" href="/assets/fonts/syne-latin-800-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/assets/style.css">
  <link rel="stylesheet" href="/assets/study.css">
  <script>document.documentElement.classList.add('js');try{{document.documentElement.dataset.theme=localStorage.getItem('nic-theme')==='day'?'day':'night'}}catch(e){{}}</script>
  <script src="/assets/workspace.js" defer></script>
</head>
<body>
  <a class="skip" href="#content">Skip to content</a>

{nav(current_nav)}

  <main id="content">
{main}
  </main>

  <footer class="foot">
    <div class="wrap">
      <p>&copy; {year} {AUTHOR}</p>
    </div>
  </footer>
</body>
</html>
"""


def tag_links(tags, tag_pages):
    """A link when that tag has a page of its own, plain text otherwise."""
    return " ".join(
        ('<a class="tag" href="/blog/tag/%s/">%s</a>' % (slugify(t), esc(t))) if slugify(t) in tag_pages
        else '<span class="tag">%s</span>' % esc(t) for t in tags)


def render_list(posts, heading, intro, all_tags, current_tag=None):
    parts = ['    <div class="wrap blog-page">', '      <h1 class="page-title">%s</h1>' % esc(heading)]
    if intro:
        parts.append('      <p class="blog-intro">%s</p>' % intro)
    if len(all_tags) >= 2:
        chips = ['<a href="/blog/"%s>All</a>' % ("" if current_tag else ' aria-current="page"')]
        for t in all_tags:
            cur = ' aria-current="page"' if current_tag and slugify(t) == slugify(current_tag) else ""
            chips.append('<a href="/blog/tag/%s/"%s>%s</a>' % (slugify(t), cur, esc(t)))
        parts.append('      <p class="blog-tags" aria-label="Filter by tag">%s</p>' % " ".join(chips))
    if not posts:
        parts.append('      <p class="glass empty">Nothing here yet.</p>')
    year = None
    for p in posts:
        if p.date.year != year:
            if year is not None:
                parts.append("      </dl>")
            year = p.date.year
            parts.append('      <h2 class="sub">%d</h2>' % year)
            parts.append('      <dl class="ledger">')
        meta = ", ".join([esc(t) for t in p.tags] + ["%d min read" % p.minutes])
        summary = '\n              <p>%s</p>' % esc(p.summary) if p.summary else ""
        parts.append(f"""        <div>
          <dt><time datetime="{p.date.isoformat()}">{short_date(p.date)}</time></dt>
          <dd>
            <p class="title"><a href="{p.url}">{esc(p.title)}</a></p>{summary}
            <p class="by">{meta}</p>
          </dd>
        </div>""")
    if year is not None:
        parts.append("      </dl>")
    parts.append("      <p class=\"blog-feed\"><a href=\"/blog/feed.xml\">RSS</a></p>")
    parts.append("    </div>")
    return "\n".join(parts)


def render_post(p, older, newer, tag_pages):
    updated = ""
    if p.updated and p.updated != p.date:
        updated = '\n          <span>Updated <time datetime="%s">%s</time></span>' % (p.updated.isoformat(), long_date(p.updated))
    tags = "\n          " + tag_links(p.tags, tag_pages) if p.tags else ""
    nav_html = ""
    if older or newer:
        cells = []
        if older:
            cells.append('<a class="older" rel="prev" href="%s"><span>Older</span>%s</a>' % (older.url, esc(older.title)))
        if newer:
            cells.append('<a class="newer" rel="next" href="%s"><span>Newer</span>%s</a>' % (newer.url, esc(newer.title)))
        nav_html = '\n      <nav class="glass post-nav" aria-label="More posts">\n        %s\n      </nav>' % "\n        ".join(cells)
    return f"""    <div class="wrap post-wrap">
      <article class="glass post">
        <header class="post-head">
          <p class="back"><a href="/blog/">All posts</a></p>
          <h1>{esc(p.title)}</h1>
          <p class="post-meta">
          <time datetime="{p.date.isoformat()}">{long_date(p.date)}</time>
          <span>{p.minutes} min read</span>{updated}{tags}
          </p>
        </header>
        <div class="prose">
{p.body}
        </div>
      </article>{nav_html}
    </div>"""


def absolute(h):
    return re.sub(r'(href|src)="/', r'\1="%s/' % SITE, h)


def atom(posts):
    latest = max([p.updated or p.date for p in posts], default=datetime.date.today())
    entries = []
    for p in posts[:30]:
        entries.append(f"""  <entry>
    <title>{esc(p.title)}</title>
    <link href="{SITE}{p.url}"/>
    <id>{SITE}{p.url}</id>
    <published>{p.date.isoformat()}T00:00:00Z</published>
    <updated>{(p.updated or p.date).isoformat()}T00:00:00Z</updated>
    <summary>{esc(p.summary)}</summary>
    <content type="html">{esc(absolute(p.body))}</content>
  </entry>""")
    return f"""<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>{esc(AUTHOR)}</title>
  <subtitle>{esc(BLOG_DESCRIPTION)}</subtitle>
  <link href="{SITE}/blog/feed.xml" rel="self"/>
  <link href="{SITE}/blog/"/>
  <id>{SITE}/blog/</id>
  <updated>{latest.isoformat()}T00:00:00Z</updated>
  <author><name>{esc(AUTHOR)}</name></author>
{chr(10).join(entries)}
</feed>
"""


def sitemap(posts):
    urls = [(SITE + "/", None), (SITE + "/blog/", None)] + [(SITE + p.url, (p.updated or p.date)) for p in posts]
    rows = []
    for u, d in urls:
        rows.append("  <url><loc>%s</loc>%s</url>" % (u, "<lastmod>%s</lastmod>" % d.isoformat() if d else ""))
    return '<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s\n</urlset>\n' % "\n".join(rows)


# ---------------------------------------------------------------------------
# Build
# ---------------------------------------------------------------------------
def build(root):
    src = root / "_blog" / "posts"
    out = root / "blog"
    src.mkdir(parents=True, exist_ok=True)

    posts, skipped = [], 0
    for f in sorted(src.glob("*.md")):
        if f.name.startswith("_"):
            continue
        p = read_post(f)
        if p.draft:
            skipped += 1
            continue
        posts.append(p)
    names = [p.name for p in posts]
    dup = {n for n in names if names.count(n) > 1}
    if dup:
        sys.exit("Two posts end up with the same address: %s" % ", ".join(sorted(dup)))
    posts.sort(key=lambda p: (p.date, p.name), reverse=True)
    listed = [p for p in posts if not p.unlisted]

    written = {}

    def put(path, content):
        written[path] = content

    tags = []
    for p in listed:
        for t in p.tags:
            if slugify(t) not in [slugify(x) for x in tags]:
                tags.append(t)
    tags.sort(key=str.lower)
    tag_pages = {slugify(t) for t in tags} if len(tags) >= 2 else set()

    put(out / "index.html", page(
        "%s | %s" % (BLOG_TITLE, AUTHOR), BLOG_DESCRIPTION, "/blog/",
        render_list(listed, BLOG_TITLE, esc(BLOG_INTRO), tags), current_nav=True))

    if len(tags) >= 2:
        for t in tags:
            sub = [p for p in listed if slugify(t) in [slugify(x) for x in p.tags]]
            put(out / "tag" / slugify(t) / "index.html", page(
                "%s | %s | %s" % (t, BLOG_TITLE, AUTHOR), "Posts tagged %s." % t, "/blog/tag/%s/" % slugify(t),
                render_list(sub, t, "", tags, current_tag=t), current_nav=True))

    for k, p in enumerate(posts):
        older = newer = None
        if not p.unlisted:
            idx = listed.index(p)
            older = listed[idx + 1] if idx + 1 < len(listed) else None
            newer = listed[idx - 1] if idx > 0 else None
        put(out / p.name / "index.html", page(
            "%s | %s" % (p.title, AUTHOR), p.summary or BLOG_DESCRIPTION, p.url,
            render_post(p, older, newer, tag_pages), current_nav=True, noindex=p.unlisted,
            kind="article", published=p.date))

    put(out / "feed.xml", atom(listed))
    put(root / "sitemap.xml", sitemap(listed))

    # Write what changed
    changed = 0
    for path, content in written.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.exists() or path.read_text(encoding="utf-8") != content:
            path.write_text(content, encoding="utf-8")
            changed += 1

    # Remove pages for posts that no longer exist. Only pages this script built are touched.
    removed = 0
    scan = [d for d in out.iterdir() if d.is_dir()] if out.exists() else []
    if (out / "tag").exists():
        scan += [d for d in (out / "tag").iterdir() if d.is_dir()]
    for d in scan:
        idx = d / "index.html"
        if d.name in ("tag", "img") and d.parent == out:
            continue
        if idx.exists() and idx not in written and MARKER in idx.read_text(encoding="utf-8"):
            shutil.rmtree(d)
            removed += 1
    tag_dir = out / "tag"
    if tag_dir.exists() and not any(tag_dir.iterdir()):
        tag_dir.rmdir()

    unlisted = sum(1 for p in posts if p.unlisted)
    print("%d post%s built (%d listed, %d unlisted), %d draft%s skipped. %d file%s changed, %d page%s removed."
          % (len(posts), "" if len(posts) == 1 else "s", len(listed), unlisted, skipped,
             "" if skipped == 1 else "s", changed, "" if changed == 1 else "s", removed, "" if removed == 1 else "s"))


def new_post(root, title, tags):
    name = slugify(title)
    if name in RESERVED:
        sys.exit("'%s' is reserved, pick another title" % name)
    path = root / "_blog" / "posts" / (name + ".md")
    if path.exists():
        sys.exit("%s already exists" % path.relative_to(root))
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = ["---", "title: %s" % title, "date: %s" % datetime.date.today().isoformat()]
    if tags:
        lines.append("tags: %s" % tags)
    lines += ["draft: true", "---", "", ""]
    path.write_text("\n".join(lines), encoding="utf-8")
    print("Created %s" % path.relative_to(root))
    print("It is marked draft: true. Remove that line when it is ready, then run the build.")


def main():
    ap = argparse.ArgumentParser(description="Build the blog from Markdown.")
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent), help=argparse.SUPPRESS)
    sub = ap.add_subparsers(dest="cmd")
    n = sub.add_parser("new", help="start a new post")
    n.add_argument("title")
    n.add_argument("--tags", default="")
    args = ap.parse_args()
    root = Path(args.root)
    if args.cmd == "new":
        new_post(root, args.title, args.tags)
    else:
        build(root)


if __name__ == "__main__":
    main()
