# scenery.local

A map of local music scenes that you scrub through time. Bands appear, share members and bills, and split up. The first cities are Vancouver and Montreal, and people can add others.

This is an early prototype. It is inspired by Wikimedia, though the two are not connected, and is working towards being a nonprofit.

## How it works

- **Bands, not people.** The map names bands and never who was in them, unless a band is named after somebody.
- **Two kinds of link.** Two bands are linked if they shared members, or if they shared a bill or a record.
- **Anyone can add things.** There is no sign-up and no email. People vouch for what others add, can say they remember it differently, and can read the history of every page.
- **Cities start with one band.** Any account that has signed the community code can add a city. It joins the list under the title once a band has been active there. A band can be in more than one city, and the years may overlap.
- **Rooms too.** Anyone can add a room in any city, with rough years, the neighbourhood and the bands who played there. The same name in two cities is two rooms.
- **Size is not a secret.** Bands with more links, and more people who remember them, are drawn bigger. That is the whole formula.
- **Punk rules.** Harassment, threats or hate means you are out. The full community code is in the site.

## Run it

```
npm install
npm run build   # works out where the bands sit and writes the scene files
npm start       # then open http://localhost:8000
```

Opened this way, you can try everything, but what you add stays in your own browser. Nobody else sees it.

To try it with the shared server, also run `npm run server`, then open http://localhost:8000/?server=8787. What you add then stays on your computer, in `server/.wrangler`.

## Staging

Every push to `main` runs the tests, then updates https://codydjango.github.io/local.scenery/. What people add there is kept on a shared server, so everyone sees it.

## The server

A small Cloudflare Worker in `server/`, with one database that holds everything people add, pictures included. To put a new version up, run `npx wrangler deploy -c server/wrangler.jsonc`. Merging does not do that, so put the server up first when a change needs both.

- **The trust rules are checked there**, whatever a browser claims. `server/rules.js` has them all. If you change a rule in the site, change it there too.
- **An account is a secret key kept in your browser.** The server only stores a hash of it. Your page can show the key as a picture to scan, a link or a code, to use the account on another device or get it back later. Lose every copy and the account is gone. Nobody can look it up for you.
- **A key cannot be changed yet**, so anyone who gets hold of one can keep using that account. There are no passkeys either: they are tied to a web address, so they should wait for the site's final one.
- **The first account becomes the curator.**
- **What is covered or taken down** is only sent to its author and to curators.
- **Everything else is public**, as JSON, at `/data`.

### Safety copy

Once a day, `.github/workflows/copy.yml` saves what people added, pictures included, to the [safety-copy release](https://github.com/codydjango/local.scenery/releases/tag/safety-copy). It skips days when nothing changed. The site never reads it.

- **It has what any visitor can see.** No account keys, and nothing covered or taken down. So it can bring back bands, rooms and posters, but not anyone's sign-in.
- **Only the newest copy is kept**, and not in git, so what is removed from the site is gone from the copy within a day.
- **It will not replace a good copy with a much smaller one.** The run fails instead. If the drop is real, run the workflow by hand and tick the box.
- **New kinds of data are left out** until they are added to `scripts/save-copy.mjs`.
- GitHub pauses daily runs in a public repository after 60 days without activity. Turn it back on under Actions.

## What is where

| Path | What it is |
|---|---|
| `site/index.html` | The whole site: page, styles and code |
| `site/local.js` | Keeps things in the browser when there is no server |
| `site/server.js` | Talks to the shared server |
| `site/keys.js`, `site/qr.js` | Turn an account's key into a code, a link or a picture, and back |
| `server/` | The shared server and its rules |
| `site/scene.json`, `site/scene-montreal.json` | The Vancouver and Montreal scenes, made by the build scripts |
| `scripts/build-vancouver.mjs`, `scripts/build-montreal.mjs` | Bands, links, rooms and their sources. Edit these, then run the build |
| `scripts/scene.mjs` | Works out where the bands sit. Shared by every city |
| `.github/workflows/staging.yml` | Tests, then updates the staging site |
| `scripts/save-copy.mjs`, `.github/workflows/copy.yml` | The daily safety copy of what people added |
| `tests/flow.py` | Goes through the site as several people. Needs Python, Playwright and Chrome |
| `tests/shared.py` | Starts the server and checks the rules, and two people in two browsers. Needs the same |

Please don't add the names of band members to the data, tests or issues.

## Licences

- **Code:** [AGPL-3.0-or-later](LICENSE). If you run a changed version for other people, you have to share your changes.
- **Scene data and what people add:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Facts came from Wikipedia and other public pages, each linked from its band, and from first-hand memory.
- **`site/qr.js`:** [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 by Kazuhiko Arase, MIT, minified.
- **Fonts:** see [site/fonts/LICENSES.txt](site/fonts/LICENSES.txt).
- **Show posters** belong to the artists who made them.

## AI

AI helps write the code and gathered the first facts from public pages. It does not make bands, memories or history.
