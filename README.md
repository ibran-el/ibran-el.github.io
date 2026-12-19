## V7 update

The Projects portal now expands only the live laptop display into a flat, tablet-like screen. The keyboard and laptop body remain in the study. Explorer controls, sidebar navigation and the opening contact envelope are unchanged. The screen animates between the original display corners and a front-facing rectangle, reversing when returning home.

## V6 update

Restores the original V4 laptop artwork and screen perspective (no split chassis or artificial rotation). The V5 Explorer sidebar and opening contact envelope remain. The mobile screen retains its flat, tablet-like presentation.

# The Living Study — Nicholaus Ladislaus

A little corner of the internet: a cinematic illustrated workspace, interactive project
artworks, papers, notes and a blog. The site is plain HTML, CSS and JavaScript,
with a small dependency-free Python blog builder. No npm install or backend.

## First time: install this redesign

Use the existing `ibran-el/ibran-el.github.io` repository. Do not create a new
repository, delete `.git`, or force-push. Keep your original history.

### GitHub Desktop (Windows, easiest)

1. Install GitHub Desktop if needed, sign in, and choose **File > Clone repository**.
   Select `ibran-el/ibran-el.github.io`. If you already have a clone, open that
   repository and **Fetch origin**, then **Pull origin**.
2. Optional but recommended: create a branch named `workspace-redesign` from
   `main`, so you can inspect the update before deploying.
3. Extract the redesign ZIP. Open the extracted folder and copy its **contents**
   into the existing repository folder. Replace files when prompted. Include
   `.github/`, `.gitignore` and `scripts/`. Do not copy the outer folder itself.
4. Preview locally (below). In GitHub Desktop, review the Changes tab. Confirm
   `_blog/drafts/dummy-post.md` and `_site/` are NOT listed. If they are listed,
   stop and exclude them before committing.
5. Enter a commit message such as `Redesign personal website as an interactive workspace`.
   Commit and push. If you made a branch, publish the branch, open a pull request,
   and merge it into `main` only after review.
6. On the GitHub repository, go to **Settings > Pages > Build and deployment**.
   Set **Source** to **GitHub Actions**. The workflow is already supplied; do not
   create a second workflow. In **Actions**, open **Build and deploy personal site**
   and select **Run workflow** on `main` if it has not already run successfully.
7. Once the deployment job succeeds, open https://ibran-el.github.io/ and refresh.
   If it looks unchanged, try a hard refresh (Ctrl+F5) and check the Actions log.

If you prefer Git from the terminal, clone/pull first, copy the files as above,
then run `git status`, `git add -A`, `git diff --cached --stat`, `git commit -m
"Redesign personal website"`, and `git push`. Review staged filenames before
committing; never force-push. If your GitHub Actions source is not enabled, set
it as described in step 6.

The workflow automatically rebuilds blog posts and deploys the public files
on each push to `main`. It only uploads `_site/`, not your Markdown source,
drafts, scripts, README or repository metadata. It does not push generated files
back into the repository. The generated `blog/` pages in this ZIP are an initial
snapshot for local preview, not the authority for future posts.

## Preview locally

Open a terminal in the repository folder. On Windows, `py` can replace `python3`.

```bash
python3 scripts/build_site.py
python3 -m http.server 8000 --directory _site
```

Open http://localhost:8000. Stop the server with Ctrl+C. Re-run the build when
you change content (the server can remain running). Do not publish `_site/` by
hand; it is ignored by Git and the workflow regenerates it.

## Writing blog posts

There are two ways to start.

**On GitHub, without installing anything**

1. Open `_blog/posts/_example.md` for the full Markdown guide.
2. In `_blog/posts/`, choose **Add file > Create new file**.
3. Name it something like `my-first-post.md`. Paste this starter:

```markdown
---
title: My first post
date: 2026-12-19
summary: A short line for the blog list.
tags: Notes, Diary
draft: true
---

Write your post here.

## A heading

Use **bold**, *italics*, links, and code blocks.
```

4. Change the title, date, tags and text. Remove `draft: true` when ready, then
   commit to `main` (or merge a pull request). The Pages workflow generates
   the article, blog listing, RSS feed, sitemap and tag pages automatically.
   Its address is `/blog/my-first-post/`, based on the filename.

**Locally, for private drafts**

The ZIP includes `_blog/drafts/dummy-post.md`. The entire `_blog/drafts/`
directory is ignored by Git and excluded from the deployment. Copy the dummy
to a new name inside that folder and write there. When ready, move or copy it
into `_blog/posts/`, update the date, remove `draft: true`, build and preview,
then commit and push. Keep filenames lowercase, with hyphens.

Alternatively, `python3 _blog/build.py new "My title" --tags Diary` creates a
new Markdown file in `_blog/posts/` with `draft: true`. Move it into
`_blog/drafts/` first if you want to keep the source private.

**Important distinction**

- An uncommitted local file is not uploaded by Git or deployed by GitHub Pages.
- A committed but unpushed file is also local until pushed.
- `draft: true` prevents the blog builder from generating the article, but if
  you push its Markdown file to this **public** repository, anyone can read it
  there. Draft status is not privacy.
- `_blog/posts/_example.md` starts with an underscore and is never built.
  It is safe as a public instructional template, not as a place for private notes.
- `.gitignore` does not untrack a file that has already been committed. Avoid
  using GitHub's browser upload for the local drafts folder; browser uploads
  bypass your local Git ignore rules.
- `unlisted: true` generates a page without listing it or adding it to the feed
  or sitemap. Anyone with its link can still read it.
- To unpublish a post, delete its Markdown file or add `draft: true`, commit
  and push. The builder removes previously generated pages for that post, but
  Git history and copies elsewhere may still contain it.

### Images, code and formatting

Place publishable post images in `blog/img/`, then reference them using
`![A useful description](/blog/img/image.webp)`. Use headings, tables, fenced
code blocks, nested lists and quotes. The full syntax is in
`_blog/posts/_example.md`. The existing parser supports raw HTML for additional
features; use it only for trusted content and do not add untrusted scripts.

## Editing other sections

| What | Where |
| --- | --- |
| Welcome and biography | `index.html`, `.study-intro` and `#background` |
| Projects | `index.html`, `#work` |
| Research publications | `index.html`, `#research` |
| Artwork / Sketchbook | `index.html`, `#art` |
| Contact and social links | `index.html`, `#contact` |
| Blog intro and shared blog navigation | `_blog/build.py` |
| Colours, typography and layout | `assets/style.css` (workspace redesign section near the end) |
| Lamp / day-night switch and navigation highlight | `assets/workspace.js` |
| Existing animated name and project artwork | `assets/main.js` |

For a project without public code, copy a row in the **More things I worked on** list.
For a featured project, copy a `<article class="plate">` inside `.cx-track`
and edit its title, description, tools and links. Remove the canvas if you
don't have an artwork; an ordinary `<img>` with alt text can go in `.plate-art`.
The carousel builds tabs automatically. To create a new interactive canvas,
use the existing `makePlate` pattern and register a new unique canvas ID in
`assets/main.js`.

For a paper, copy one `<div>` in the research ledger, retaining the date,
title, link and accurate status. For a sketch, put an image under
`assets/drawings/` and add a figure in `#art-gallery` (remove the empty placeholder first), e.g.:

```html
<figure>
  <img src="/assets/drawings/my-sketch.webp" alt="Description of the drawing" loading="lazy">
  <figcaption>My sketch, December 2026.</figcaption>
</figure>
```

The workspace illustration is an optimized WebP in `assets/study-room.webp`. Its visible
labels are real HTML links/buttons positioned with percentage CSS variables
(`--x` and `--y`), not text baked into the image. On smaller screens, a
single collapsible menu provides direct links; room pins remain tappable. Navigation
always works without the artwork or JavaScript.

## What is deployed

`index.html`, `404.html`, `favicon.ico`, `robots.txt`, `sitemap.xml`,
`assets/` and `blog/` only. Build script: `scripts/build_site.py`. Workflow:
`.github/workflows/pages.yml`. The staging directory is `_site/`.

## Notes

- The original project canvases, carousel, publications, education, experience
  and source links were retained. The detailed background is collapsible.
- The original particle name is prominent again. Move the pointer across it to scatter grains, or select Replay to reconstruct it from noise. Touch also works; vertical scrolling is preserved.
- The desk illustration is a generated 3D-style WebP scene asset; it is not presented as one
  of Nic's personal drawings. The sketchbook is ready for his own art.
- The original pointer-reactive ink ribbons and bubbles are restored on the home page, with a theme-aware palette. Bubbles drift away from the pointer; click empty space to pop or release bubbles. The workspace responds to pointer movement with gentle depth and light.
- The lamp switches between night and day interface themes and brightens the room, remembering the
  setting locally in the browser. Canvas animations respect reduced motion.
- Fonts: Syne and Newsreader, self-hosted under SIL OFL 1.1. Licences are in
  `assets/fonts/`.

### Cinematic workspace artwork

The hero artwork is `assets/study-room.webp`, a 3D-style rendered image (not a live 3D model). The cursor-controlled perspective, lighting and accessible object links remain separate layers. The existing day/night interface toggle brightens the same room artwork in day mode. To replace the artwork, update its path and dimensions in `index.html`, then adjust the `--x`, `--y`, `--hit-w` and `--hit-h` hotspot percentages to match the new object positions. The original particle, aurora and bubble physics are retained; the title now reads Nicholaus and the atmosphere is composited over the rendered room. Some glow and bubbles in the scene artwork are baked into the illustration; the live Canvas effects are separate.

## Living Study tour

The home page has one persistent navigation menu (collapsed to Menu on mobile). Six accessible room-object links open a focused view of the corresponding object. Only one main section is displayed at a time; links such as /#research are shareable and browser Back/Forward work. With JavaScript disabled, ordinary links scroll to the full section content. Hover or focus a pin to identify the object; on mobile, tap a pin or open Menu. The lamp changes theme. The Projects view first shows lightweight still frames of the original interactive illustrations; select a project to open its live illustration and details. The project screen retains the original interactive Canvas illustrations; research and background use paper folios, the art section uses a sketchbook, writing uses the typewriter, and contact uses a letter. These are styled HTML, not inaccessible image-only pages. The illustration is a rendered 3D-style image, not a realtime 3D model. All scene imagery is decorative generated art, not represented as your personal drawings.

- Homepage text and content: `index.html`. The art gallery is `#art-gallery`; replace the empty-sketch placeholder when adding your own drawings.
- Room and object styling: `assets/study.css`; arrival transitions: `assets/study.js`; motion/theme: `assets/main.js` and `assets/workspace.js`.
- The homepage automatically previews up to three listed blog posts when `scripts/build_site.py` runs. There are no fictional sample posts in the public site. The actual articles remain Markdown files.
- `draft: true` excludes a post from the generated site, but does not make a pushed source file private. Keep confidential notes outside the public repository or inside the ignored local drafts directory, and check Git status before pushing.
- Both email addresses are included in Contact. Phone numbers and academic records are intentionally excluded from the public site.

### Scene architecture (v4)

The room is now composited from an inpainted background and individual transparent WebP props. The laptop, research notebook, sketchbook, typewriter, envelope, bookshelf books, lamp, mug and foreground chair each have their own layer. `assets/layers/geometry.json` documents their positions, dimensions, depth coefficients and the laptop screen's four corners; the same geometry is embedded in `index.html` under `#scene-geometry` so the site works without fetching JSON. When changing the artwork, keep both copies aligned and update the corresponding room hotspots. The original complete room artwork remains a static fallback.

The scene stays in place while the selected prop moves forward. The live interface is animated from the object's measured screen rectangle using a shared-element transform. Projects expands the display alone from the original screen quadrilateral into a flat screen, leaving the cutout laptop on the desk. The File Explorer window opens inside the expanding display. Window controls, search, the Projects desktop icon, taskbar, and existing interactive project illustrations work. Its wallpaper mirrors the existing aurora and bubble canvases without a second simulation. On phones the close-up uses an unskewed, touch-friendly desktop.

Research uses two ruled notebook leaves with handwritten-style local font fallbacks (Segoe Print, Bradley Hand, Comic Neue or Comic Sans MS), blue ink and red margin notes. During the transition, independently masked book leaves articulate before revealing the live HTML notes. The source is generated decorative art, not a personal drawing. The other props use local paper/folio transitions. Returning to Home moves the object back to its original position. Reduced-motion preferences bypass these transitions. No 3D engine or additional runtime dependencies were introduced.

- Room, individual props and page leaves: `assets/layers/`.
- Live transitions and desktop controls: `assets/study.js`.
- Layer compositing, PC and handwritten notebook styles: `assets/layers.css`.
- Original pointer-responsive aurora, bubbles, particle typography and project illustrations: `assets/main.js`.

The real-time room is still a lightweight 2.5D composition, not a full 3D model. Some original lighting and aurora are baked into the room artwork, and individual cutout silhouettes are hand-traced approximations. Actual handwriting fonts depend on the visitor's device. Blog generation and the Git-ignored private draft workflow are unchanged.

### V8 transition refinements

Research uses two live page planes projected from the original desk notebook, with a shared spine and real page textures that give way to readable notes. The original book is already open, so the transition lifts and flattens it rather than closing it artificially. On compact layouts the pages remain stacked and use a simpler transition. Blog uses one continuous sheet that feeds from the stationary typewriter roller before expanding into a typewritten reading surface. Existing post markers and all other V7 interfaces remain unchanged.

### V9 research notebook
The study now contains a closed research notebook. Its cover is a separately textured leaf, matching the desk object. Desktop opening lifts it closed, then unfolds the cover around the spine to reveal the existing notes, without transitioning between different heart illustrations. Compact layouts retain the simpler stacked-page transition. All other V8 interactions are unchanged.
