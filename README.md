# Name Maker

Turns Arabic, English or mixed text into models you can 3D print. It runs entirely in the browser: no server, no accounts.

**Open it:** https://op4122.github.io/name-maker/

## What works now

The home page shows the name you type standing on its plate and starts any product with it. Your saved designs wait there too, and the site name always leads back to it.

Turn a name into a stand, a two-language stand, a big initial with the name across it, a keychain or a plain name. Combine several names in one design, start from a suggested layout, then drag, turn and resize names on the model. Choose from 37 fonts or upload your own, pick the word order, join loose dots and letters with a backing or bridges, put the backing behind all names or only some, choose how far from the back each name starts, stand a design on one wide foot, on small feet under the letters you tap or on its own edge, undo anything, keep designs in the browser, and download a 3MF that opens in Bambu Studio with its colours, an STL, a picture or the design itself. A saved design works as a template: type the next name and it is arranged the same way. The screen comes in English and Arabic, and starts in the language of the browser. The [roadmap](docs/superpowers/plans/2026-12-23-roadmap.md) lists what comes next.

No fit, clearance or strength has been proven on a real print yet.

## Print settings

Set up for the Bambu Lab X2D. Edit [`config/print.ts`](config/print.ts) for another printer: bed size, nozzle, layer height, smallest stroke and gap, clearances, and the WhatsApp number. Everything in that file is public, because the site is.

## Run it yourself

Needs Node 22.

```sh
npm ci
npm run dev      # open the address it prints
npm test         # text, geometry and file tests
npm run build    # build the site into dist/
npm run e2e      # browser tests, run against dist/
npm run pictures # the home page's product pictures, after a build
```

The browser tests need Chromium once: `npx playwright install chromium`. They also save pictures of the sample designs in `screenshots/`.

Every push to `main` runs all tests and goes live only if they pass. This needs **Settings → Pages → Source: GitHub Actions**.

## Fonts

Every font is a full, openly licensed file from Google Fonts, stored in `public/fonts/<font>/` next to its licence. To add one, add it to `core/fonts/catalog.ts` and run `npm run fonts`.
