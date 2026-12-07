# Personal site

My portfolio, hosted for free on GitHub Pages. It is plain HTML and CSS with no build step, so every change is an edit to a text file.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | All the content: intro, projects, tools, contact |
| `assets/style.css` | Colours, fonts and layout. The design tokens are at the top of the file |
| `assets/favicon.svg` | Browser tab icon |
| `404.html` | Page shown for addresses that don't exist |

## Preview locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Common edits

- **Change the intro or tagline:** edit the `hero-copy` block in `index.html`.
- **Add a project:** copy one `<article class="row">` block in the Projects section, paste it at the top of the list (newest first) and change the year, title, text and link.
- **Update the chart:** the numbers and positions live in the two `<svg class="curve ...">` blocks at the top of `index.html`. Comments in the file explain where the data comes from.
- **Add a CV or email link:** replace the `EDIT` comment in the Contact section.
- **Change colours or fonts:** edit the variables at the top of `assets/style.css`. Dark mode has its own set just below.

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
