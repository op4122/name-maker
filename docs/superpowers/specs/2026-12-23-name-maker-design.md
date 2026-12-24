# Name Maker: design

Approved in outline on 2026-12-23. Lines marked **(my call)** were not in the
request; change any of them before the stage that uses them.

## Intent

A browser-only tool that turns Arabic, English or mixed text into models that
print cleanly. The maker uses it first. Later, customers design in it and send
the design over WhatsApp. Correct Arabic lettering matters most: a wrong join or
a lost dot makes the product unsellable.

**Goals:** correct shaping and order; models that slice without repair; designs
that always reopen; honest warnings.
**Non-goals:** server, accounts, payments, slicing, sending jobs to a printer.
**Would count as failure:** silently changing someone's design; exporting a model
with loose parts; claiming a fit or strength that no real print has shown.

## Approaches considered

| Choice | Options | Picked |
|---|---|---|
| Home | New public repo, or a folder inside Rival | **New repo.** Rival publishes from `main`, so sharing it mixes two products in one deploy |
| Geometry | Outlines first in 2D then extrude, or 3D booleans throughout | **Outlines first (my call).** Bridges, clearances, stroke checks and backings are all 2D problems. Manifold does the extrusion and the few true 3D cuts, and proves each solid is closed |
| Deploy | GitHub Actions build, or committed build files | **Actions (my call).** Tests must pass before anything is published |

## Structure

- `core/`: pure functions, no interface code. Runs in a Web Worker and in tests.
- `ui/maker`, `ui/customer`: two screens over the same core.
- `config/print.ts`: bed, nozzle, layer height, minimum stroke, clearances,
  approved fonts/sizes/modes, WhatsApp number, customer screen switch (off).
- `public/fonts/`: full TTFs with a licence file for each.

Pipeline: design JSON -> line order (bidi-js) -> shaping (harfbuzzjs) ->
outlines (Clipper2) -> checks and fixes -> joining mode -> product style ->
solids (manifold-3d) -> preview, 3MF, STL.

## The design file

One JSON object with a `version`. Each version change ships with an upgrade step
and a saved sample of the old version that a test must open for ever.
The link holds the same JSON, compressed, after `#`. An uploaded font is stored
inside the design file; a link cannot carry it, so the app warns before sharing.
Fixes the user accepts are stored in the design, so it reopens identically.

## Joining modes

**Fused.** Items get stepped heights. Where two overlap, the lower item keeps its
body up to its own top and the taller item starts there **(my call)**, so colour
parts touch but never overlap. The union must be exactly one piece.

**Interlocked.** Items lie flat and cross flush. At a crossing one piece loses its
top half and the other its bottom half. The second kind is turned over to print,
so every slot faces up and that piece's front face prints on the bed.
- A piece can have slots on one face only. Items that cross in a loop of three
  cannot satisfy that, so the app warns and suggests a different layout.
- Slots stop sliding and turning. Only friction or glue stops lifting. The app
  says so.

**Snap.** Pegs are on the back of the letters and holes are in the backing. Letters
print face-down, pegs up, without supports **(my call)**. Two pegs per piece, or
one non-round peg where only one fits, such as a dot.

**Clearance** means the gap on each side, not the total **(my call)**. The label on
the calibration print, the setting and the tests all use this meaning.

## Products

A product is a starting point: it fills in fonts, sizes, heights and one extra shape,
as a single undo step. Everything stays editable. A foot or a ring takes the colour of
the backing. Stands print lying on their back, and the preview shows them standing.
How far a stand can lean is worked out from its centre of mass as if it were filled
evenly, so it is a guide **(my call: warn under 8 degrees)**.

A design remembers the layout it follows. Retyped names are arranged the same way
until one is moved by hand, so a saved design works as a template.

## Checks

Loose parts, thin strokes, narrow gaps, one item hiding another, stands that may tip, weak crossings,
missing characters, larger than the bed. Each shows on the model with a one-tap
fix where one exists. Nothing changes until it is tapped.

## Export

3MF as the request describes. Also STL, PNG, design file and print summary.

The first files opened in Bambu Studio as one colour. Checked on 2026-12-24 in
Bambu Studio 2.5.0 and in the source of 2.5.3 and 2.9.2: colours in a plain 3MF
are only offered in a window, and skipping it gives one colour. So the file is
now a Bambu Studio project: X2D selected, one PLA filament per colour, purge
tower placed clear of the model within reach of both nozzles, and purge amounts
by colour. In 2.5.0 with the X2D presets of 2.5.3 it opens without any question
and slices. For slicing, that old version needed the H2D's printer commands,
because it cannot read the X2D's. Not tried: Bambu Studio 2.9 itself, and a real print.

## Fit test

Slots and pegs at 0.10 to 0.30 mm, each labelled. Results are saved on the device
and can be copied into the config, because only the config reaches customers
**(my call)**. Until then: 0.20 mm, shown as "not tested".

## Limits to know

- With no accounts, anyone who has the address can open the maker screen, export
  included. When the customer screen goes live, the config decides which screen
  opens first, but that hides the maker screen rather than locking it.
- The WhatsApp number is public once it is in the config.
- The site shares browser storage with other `op4122.github.io` sites, so all
  saved data uses its own prefix.
- Printer: Bambu Lab X2D Combo (confirmed 2026-12-24). 256 mm bed, 0.4 mm nozzles, 0.2 mm layers. The second nozzle misses the leftmost 20.5 mm.

## Tests

The seven sample texts run through every mode in Vitest: closed solids, one piece
when fused, no overlap and correct clearance when assembled, correct joins and
order, identical reopening, valid 3MF. Playwright covers both screens and saves
screenshots for checking by eye.

## Stages

1 core text, fused, export. 2 several items and layout. 3 product styles.
4 interlocked. 5 snap and fit test. 6 customer screen. 7 long text and splitting.
8 polish. (Changed 2026-12-24: names and name products come before long text.) After each: all tests pass, commit, deploy, and a "try this" note.
