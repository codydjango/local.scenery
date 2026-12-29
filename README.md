# scenery.local

A map of local music scenes that you scrub through time. Bands appear, share members and bills, and split up. The first cities are Vancouver and Montreal, and people can add others.

This is an early prototype. It is inspired by Wikimedia, though the two are not connected, and is working towards being a nonprofit.

## How it works

- **Bands, not people.** The map names bands and never who was in them, unless a band is named after somebody.
- **Two kinds of link.** Two bands are linked if they shared members, or if they shared a bill or a record.
- **Anyone can add things.** There is no sign-up and no email. People vouch for what others add, can say they remember it differently, and can read the history of every page.
- **Cities start with one band.** Any account that has signed the community code can add a city. It joins the list under the title once a band has been active there. A band can be in more than one city, and the years may overlap.
- **Size is not a secret.** Bands with more links, and more people who remember them, are drawn bigger. That is the whole formula.
- **Punk rules.** Harassment, threats or hate means you are out. The full community code is in the site.

## Run it

```
npm install
npm run build   # works out where the bands sit and writes the scene files
npm start       # then open http://localhost:8000
```

Opened this way, you can try everything, but what you add stays in your own browser. Nobody else sees it.

## Staging

Every push to `main` runs the tests, then updates https://codydjango.github.io/local.scenery/. It works the same way: what you add there stays in your browser.

**The trust rules are not secure yet.** They run in the browser, so they only show how it should feel. A real site has to check every rule on a server.

## What is where

| Path | What it is |
|---|---|
| `site/index.html` | The whole site: page, styles and code |
| `site/local.js` | Keeps things in the browser when there is no server |
| `site/scene.json`, `site/scene-montreal.json` | The Vancouver and Montreal scenes, made by the build scripts |
| `scripts/build-vancouver.mjs`, `scripts/build-montreal.mjs` | Bands, links, rooms and their sources. Edit these, then run the build |
| `scripts/scene.mjs` | Works out where the bands sit. Shared by every city |
| `.github/workflows/staging.yml` | Tests, then updates the staging site |
| `tests/flow.py` | Goes through the site as several people. Needs Python, Playwright and Chrome |

Please don't add the names of band members to the data, tests or issues.

## Licences

- **Code:** [AGPL-3.0-or-later](LICENSE). If you run a changed version for other people, you have to share your changes.
- **Scene data and what people add:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Facts came from Wikipedia and other public pages, each linked from its band, and from first-hand memory.
- **Fonts:** see [site/fonts/LICENSES.txt](site/fonts/LICENSES.txt).
- **Show posters** belong to the artists who made them.

## AI

AI helps write the code and gathered the first facts from public pages. It does not make bands, memories or history.
