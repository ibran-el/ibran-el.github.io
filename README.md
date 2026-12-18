# Personal site

My portfolio, hosted for free on GitHub Pages. It is plain HTML, CSS and JavaScript with no build step and no libraries, so every change is an edit to a text file.

My name resolves out of coloured noise at the top. The projects with public code sit in a carousel, and each one is drawn as its own interactive artwork. Only the Spot the Mask chart shows real results. The other four are illustrations of what each project does, and the page says so. Behind everything are three overprinted ink ribbons in cyan, magenta and yellow, and a few clear soap bubbles. The ribbons drift and bend towards the pointer, the bubbles drift away from it, and clicking a bubble pops it. All the text sits on frosted glass so the background never competes with it. Below the projects are my papers, my background and my contact details. My writing and diary live on a separate Blog page.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | All the text: intro, projects, research, background, contact |
| `assets/style.css` | Colours, type and layout. The design tokens are at the top, dark mode just below them |
| `assets/main.js` | The hero animation, the five artworks, the project carousel and the page background (`initBackdrop`) |
| `assets/fonts/` | Syne and Newsreader, self-hosted, with their licences |
| `assets/favicon.svg`, `favicon.ico`, `assets/apple-touch-icon.png` | Browser tab icon: an N with a cyan and magenta fringe. The SVG is the source, the other two are rendered from it |
| `404.html` | Page shown for addresses that don't exist |
| `_blog/posts/` | The blog posts, one Markdown file each. `_example.md` explains the syntax and is not published |
| `_blog/build.py` | Turns those files into the pages below. Python 3, no libraries |
| `blog/`, `sitemap.xml` | Built by the script. Don't edit them by hand, edit the Markdown and build again. `blog/img/` is for pictures used in posts and is never touched by the build |
| `robots.txt` | Points search engines at the sitemap |

## Preview locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Common edits

- **Change the intro or tagline:** edit the `intro` section and the `tagline` paragraph in `index.html`.
- **Add a paper, a job or a degree:** copy one `<div>` row inside the matching `<dl class="ledger">`. The left cell is the date or label, the right cell is the text.
- **Change a project's text:** each project is one `<article class="plate">` block in `index.html`. The year, title, description, tools line and link are plain text.
- **Update the Spot the Mask results:** change the `LOSS` and `LOSS_NOTE` lists near the top of the first artwork in `assets/main.js`, then update the matching text in `index.html`.
- **Add a project:** copy one `plate` block inside `<div class="cx-track">`, give its `<canvas>` a new `id`, write a draw function in `assets/main.js` (use `makePlate` as the other artworks do) and register it in the list at the bottom of the file under that `id`. The carousel builds its tabs, buttons and counter from the plates it finds, so nothing else needs editing. A project without an artwork can simply drop the canvas. Projects without public code go in the "Also built" list instead.
- **Shorten a tab name:** the tab uses the plate's title. Add `data-tab="Short name"` to the `<article>` when the title is too long, as the dyslexia project does.
- **Reorder projects:** move the `plate` blocks around inside `cx-track`. The first one is what people see first.
- **Tune the background:** `initBackdrop` in `assets/main.js` has its settings at the top. `RIBBONS` sets where each ribbon sits and how it moves, `layerAlpha` in `drawRibbons` sets how strong the ink is, `BUSY_MS` and `IDLE_MS` set how often it redraws, and `REACH` sets how far the pointer reaches. The number of bubbles is `n` in `makeBubbles`. To remove the background, delete the two `<canvas>` lines (`backdrop` and `bubbles`) at the top of `<body>` in `index.html`.
- **Put text on glass:** add `class="glass"` to the block. The `plate-label`, the ledgers, the top bar, the carousel tab bar, the hero caption and the footer already are. The glass colours are `--glass` and friends at the top of `assets/style.css`. Keep text on glass: the ribbons are tuned so the weakest text still has about 6.5 to 1 contrast against them, but that figure counts the glass.
- **Keep bubbles off a heading:** `clearEls` in `initBackdrop` lists the text that is not on glass (the name and the headings). Bubbles fade out as they reach anything in that list.
- **Change colours or fonts:** edit the variables at the top of `assets/style.css`. The artworks read their colours from the same variables, so they follow along.

## Writing blog posts

1. Start a post with `python3 _blog/build.py new "Title" --tags Diary`. This creates `_blog/posts/title.md` with today's date, marked `draft: true`. (Or copy `_example.md`.)
2. Write it in Markdown. `_blog/posts/_example.md` lists everything that works, including code, tables, images and checkboxes.
3. Remove the `draft: true` line when it is ready, run `python3 _blog/build.py`, then commit and push. The build rewrites the post's page, the list, the tag pages, the feed and the sitemap, and removes pages for posts that no longer exist.

Settings at the top of each post: `title` and `date` are required, `summary`, `tags` and `updated` are optional. `draft: true` leaves a post out of the build. `unlisted: true` builds the page but leaves it out of the list, the feed and the sitemap and asks search engines not to index it.

**This repository is public.** `unlisted` and `draft` posts are hidden from the site, not from GitHub, so anyone who finds the repository can read the Markdown. Keep anything truly private in a folder outside the repo, or in `_blog/drafts/`, which is ignored by git.

If the site moves to its own domain, change `SITE` at the top of `_blog/build.py` and build again.

## Accessibility and fallbacks

- Every artwork has a text description for screen readers, and the project text works without JavaScript. Without JavaScript the carousel is just the five projects stacked one under another.
- The carousel is native scrolling with snap points, so swipe, trackpad and scroll wheel all work. The tabs and arrow buttons are real buttons, the left and right arrow keys work once the slides are focused, and a hidden status line announces which project is showing.
- With `prefers-reduced-motion` on, the hero, the artworks and the background are drawn once and do not animate.
- Animations pause when scrolled out of view or when the tab is in the background, and the hero stops drawing once it has settled.
- The background redraws about fifteen times a second while nothing is happening and about thirty while you move the pointer, click or scroll. If a device takes too long to draw it, it redraws less often until it keeps up.
- Without `backdrop-filter` support the glass becomes a nearly solid sheet, and with `prefers-reduced-transparency` on it becomes solid.
- Clicks only affect the bubbles on empty space or on a bubble you can see. Links, buttons, drawings and text are left alone, so selecting text never blows bubbles.
- If canvas fails, the name appears as normal text and the background is simply absent.

## Publishing

Build the blog first if you changed a post, then push to `main`. In the repository, open **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`. The site goes live at the address shown on that page.

## Using your own domain

1. Buy or register the domain, then enter it under **Settings > Pages > Custom domain**. GitHub shows the DNS records to add.
2. GitHub adds a `CNAME` file to the repo. Keep it.
3. Update the `canonical` and `og:url` addresses in `index.html` to match.

## To review before sharing widely

- The intro is a draft written from my CV. Rewrite it in my own words.
- The CV has phone numbers in it, so it is not linked. Add a copy without them if I want one on the site.
- The WaxalNet paper is listed under its current arXiv title. The CV still has an older title for it.
- MangoMeter, the class monitor, the code-switching study and the land surface temperature work have no public code, so they sit in a separate list. Move one up into Projects once its repo is public and cleaned.

## Credits

Fonts: [Syne](https://gitlab.com/bonjour-monde/fonderie/syne-typeface) and [Newsreader](https://github.com/productiontype/Newsreader), both under the SIL Open Font License 1.1. The licence texts are in `assets/fonts`.
