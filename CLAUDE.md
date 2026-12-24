# Name Maker

Browser-only app that turns Arabic, English or mixed text into 3D-printable models. The maker uses it first; customers will later design in it and send their designs. No server, accounts or payments. Deployed to GitHub Pages.

- Approved design: `docs/superpowers/specs/2026-12-23-name-maker-design.md`
- Stages and plans: `docs/superpowers/plans/`

## How to work

- Build in this order: core text and fused mode with export, multiple items and layout, product styles, interlocked, snap and fit test, customer screen, long text and splitting, polish.
- Names come first, in as many kinds of product as possible (stands, keychains and more). Long phrases are not a focus for now.
- After each stage: run all tests, commit, deploy, and tell the maker what to try. Fix failures before going on.
- Never claim a fit or strength is proven without a real print. Until the maker enters fit test results, clearance is 0.20 mm and shown as "not tested".
- If a library does not work out, say so and propose a replacement.

## Architecture

- `core/` is pure geometry with no interface code. `ui/` holds the maker and customer screens, both using `core/`.
- Geometry runs in `worker/`, never on the page's own thread. The worker must listen before it loads the engine, or early messages are lost.
- A design is one versioned JSON object (`core/design.ts`). **Old versions must always open:** when the format changes, raise the version, add an upgrade step, and keep a fixture of the old version in `tests/fixtures/`.
- Share links (`core/share.ts`) use a fixed dictionary. Never change it for the `d=` prefix, or every link already sent stops opening.
- The maker's printer is a Bambu Lab X2D Combo: two nozzles, 256 × 256 mm bed. The second nozzle cannot reach the leftmost 20.5 mm, so the 3MF export keeps several colours clear of it when they fit. These numbers come from Bambu Studio's own X2D profile.
- The browser keeps the draft, saved designs and uploaded fonts in IndexedDB (`ui/maker/library.ts`). Uploaded fonts are stored once there, but travel inside design files. A share link cannot carry them.
- The site has two pages in one document (`ui/App.tsx`, `ui/route.ts`): the home page at the plain address, and the maker screen at `#make`. A design link (`#d=…`) opens the maker screen directly, and must keep doing so. The site name leads home from anywhere, and the maker screen stays loaded behind it, so nothing is lost. The home page asks for a design with an `Order`; only the maker screen changes designs.
- The home page must appear at once: it may not import three.js, the worker or anything else heavy. The maker screen loads behind it.
- The product pictures on the home page, the picture for shared addresses and the phone icon come from real designs: `npm run pictures`. The name on the stand at the top is drawn (`ui/home/Printed.tsx`), not built.
- The maker screen has six steps (`ui/maker/Tabs.tsx`): name, product, font, colour, backing, download. A new setting goes into the step it belongs to. On a phone only the settings scroll: the model and the steps always stay on screen.
- Every text on screen comes from `ui/words/en.ts` and `ui/words/ar.ts`, never from a component. The Arabic avoids assuming who is reading, and uses the right plural for each count. Things that are left or right on the model (`sideways`) keep their sides in Arabic; everything else turns around.
- Every change on the maker screen goes through `edit` in `ui/maker/useMaker.ts`, so it can be undone.
- Print settings live only in `config/print.ts`. Never put a secret there: the site is public.
- Texts that start equally far from the back form a tier (`tiersOf` in `core/products/assemble.ts`), with a backing, rim and bridges of its own. The backing goes behind the texts in `backedBy` (`core/design.ts`), and never behind none. Loose letters of the others get bridges by themselves. Feet, legs and rings keep the backing's colour, so that no letter seems to have grown. A tier must touch something behind it, or the design is in pieces. Anything that starts in the air sets `overhang`, and only then does the 3MF turn supports on.
- A stand has three ways to stand: one wide foot, small feet under letters (`core/products/feet.ts`) or its own edge cut flat. The flat cut is made at the letters, not at the backing: a backing alone is too thin to stand on. Every fix that a warning offers is tried first, and offered only if it helps. If the cut would take a letter apart, a shallower one is made, and if none will do, another way to stand is offered.
- Lengths are millimetres. X is right, Y is up, Z is off the bed. Clearance is the gap on each side.
- Imports use `.ts` extensions, so Node can run the core directly.

## Rules for models

- Every exported solid is watertight. Every fused model is exactly one connected piece.
- 3MF: a fused design is one object with a separate aligned part per colour. Interlocked and snap designs have one object per piece, laid out on the bed. It is marked as a Bambu Studio project and names the X2D presets, because Bambu Studio drops the colours of any other file unless the user matches them by hand. Its Description says that Name Maker made it. It never contains temperatures, speeds or printer commands: those come from the presets installed with Bambu Studio. After changing `core/export/studio.ts`, open a file in Bambu Studio again.
- Fonts are full TTF files with open licences, never web subsets. Keep each licence next to its font.
- Font upload is on the maker screen only. The customer screen shows only what the config approves, has no 3MF or STL export, and stays behind its config switch, off by default.
- The maker screen cannot be locked, because the site has no server.

## Tests

Samples: منصور ; أحلام ; منصور + أحلام together ; "Ahmed" ; a long Arabic sentence ; "Ahmed أحمد 2027" ; text with tashkeel (`tests/samples.ts`).

- `npm run typecheck`, `npm test`, `npm run build`, then `npm run e2e` (it tests the built site).
- The browser tests run in Chromium only. Safari's private windows cannot keep a Blob in IndexedDB, so pictures are stored as bytes. An Arabic keyboard types its own digits, so number fields read them (`ui/maker/number.ts`).
- Slow solid checks have one file per font so that they run side by side.
- Look at the pictures in `screenshots/` after changing text or geometry. Tests have missed wrong-looking letters before.
