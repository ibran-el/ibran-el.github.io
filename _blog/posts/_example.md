---
title: How to write a post
date: 2026-12-14
tags: Notes
---

This file starts with an underscore, so the build skips it. Copy it, rename the copy to something like `my-first-post.md` and change the settings above. The file name becomes the address, so `my-first-post.md` ends up at `/blog/my-first-post/`.

The settings between the two `---` lines are:

- `title` and `date` are required. Write the date as 2026-12-14.
- `summary` is the line shown in the list. Leave it out and the first paragraph is used.
- `tags` is a comma separated list, such as `Diary, Notes`. Once two or more different tags exist, the list page shows a filter.
- `updated` shows an "Updated" date on the post.
- `draft: true` keeps the post out of the build completely.
- `unlisted: true` builds the page but leaves it out of the list, the feed and the sitemap, and asks search engines not to index it. Anyone with the address can still read it.

## What you can write

Blank lines separate paragraphs. Use **bold**, *italic*, ~~strikethrough~~, `code` and [links](https://example.org). Bare addresses such as https://example.org become links by themselves. Two spaces at the end of a line, or a backslash, force a line break.

Use `##` for a section heading and `###` for a smaller one. The page title is already the top heading.

- A bullet list uses a dash
  - indent two spaces to nest
- Start a line with `[ ]` or `[x]` after the dash for a checkbox

1. A numbered list uses numbers
2. The numbers can be anything, the first one sets where counting starts

> A quote starts with a greater-than sign.

```python
# Fenced code goes between three backticks. Put the language after the first three.
print("hello")
```

| A table | Needs a row of dashes |
|---------|----------------------:|
| left    | right                 |

Put an image in `blog/img/` and write `![Description for screen readers](/blog/img/name.jpg "Optional caption")`.

For anything else, plain HTML works: `<details>`, `<figure>`, `<iframe>` and so on. Start a block with the tag and leave a blank line after it.

## Publishing

Run `python3 _blog/build.py` from the top of the repository, then commit and push. The build rewrites `blog/`, `blog/feed.xml` and `sitemap.xml`. `python3 _blog/build.py new "A title" --tags Diary` creates a new file with today's date, already marked as a draft.
