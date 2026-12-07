# Personal site

My portfolio, hosted for free on GitHub Pages. It is plain HTML, CSS and JavaScript with no build step and no libraries, so every change is an edit to a text file.

The page is built like a small exhibition. My name resolves out of coloured noise at the top, and each project is drawn as its own interactive artwork. Only the Spot the Mask chart shows real results. The other five are generative illustrations of how each project works, and the page says so.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | All the text: intro, projects, tools, contact |
| `assets/style.css` | Colours, type and layout. The design tokens are at the top, dark mode just below them |
| `assets/main.js` | The hero animation and the six artworks, drawn on `<canvas>` |
| `assets/fonts/` | Syne and Newsreader, self-hosted, with their licences |
| `assets/favicon.svg` | Browser tab icon |
| `404.html` | Page shown for addresses that don't exist |

## Preview locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Common edits

- **Change the intro or tagline:** edit the `intro` section and the `tagline` paragraph in `index.html`.
- **Change a project's text:** each project is one `<article class="plate">` block in `index.html`. The year, title, description, tools line and link are plain text.
- **Update the Spot the Mask results:** change the `LOSS` and `LOSS_NOTE` lists near the top of the first artwork in `assets/main.js`, then update the matching text in `index.html`.
- **Add a project:** copy one `plate` block, give its `<canvas>` a new `id`, write a draw function in `assets/main.js` (use `makePlate` as the other artworks do) and register it in the list at the bottom of the file under that `id`. A project without an artwork can simply drop the canvas.
- **Add a CV or email link:** replace the `EDIT` comment in the Contact section.
- **Change colours or fonts:** edit the variables at the top of `assets/style.css`. The artworks read their colours from the same variables, so they follow along.

## Accessibility and fallbacks

- Every artwork has a text description for screen readers, and the project text works without JavaScript.
- With `prefers-reduced-motion` on, the hero and artworks are drawn once and do not animate.
- Animations pause when scrolled out of view, and the hero stops drawing once it has settled.
- If canvas fails, the name appears as normal text.

## Publishing

Push to `main`. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`. The site goes live at the address shown on that page.

## Using your own domain

1. Buy or register the domain, then enter it under **Settings → Pages → Custom domain**. GitHub shows the DNS records to add.
2. GitHub adds a `CNAME` file to the repo. Keep it.
3. Update the `canonical` and `og:url` addresses in `index.html` to match.

## To review before sharing widely

- The intro text is a first draft based on my GitHub projects. Rewrite it in my own voice once my CV is added.
- Add the live link for Bundesliga Wrapped if the Amplify app is still online (there is a comment where it goes).
- Add Education and Experience sections from my CV and LinkedIn.

## Credits

Fonts: [Syne](https://gitlab.com/bonjour-monde/fonderie/syne-typeface) and [Newsreader](https://github.com/productiontype/Newsreader), both under the SIL Open Font License 1.1. The licence texts are in `assets/fonts`.
