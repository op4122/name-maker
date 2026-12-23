# Stage 1: Core Text, Fused Mode and Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Type Arabic, English or mixed text, see it as a 3D model, fix problems, and export files that slice.

**Architecture:** `core/` turns a design JSON into 2D outlines (bidi-js, HarfBuzz, Clipper2), checks them, and extrudes solids (Manifold). A Web Worker runs it; React draws the result with Three.js. Tests call the same core from Node.

**Tech Stack:** TypeScript strict, Vite, React, Three.js, harfbuzzjs 1.6, bidi-js 1.1, clipper2-ts 3, manifold-3d 4, fflate, Vitest, Playwright, @3mfconsortium/lib3mf (tests only).

**Spec:** `docs/superpowers/specs/2026-12-23-name-maker-design.md`

## Global Constraints

- All lengths in mm. `size` is the font's em size. X right, Y up, Z out of the bed.
- `core/` imports nothing from `ui/`, React, Three.js or the DOM.
- Fonts: full TTFs, open licence, licence file beside each. At least 15 Arabic and 15 English.
- Defaults live only in `config/print.ts`: bed 256 x 256 x 256, nozzle 0.4, layer 0.2, minimum stroke 0.8, minimum gap 0.4, clearance 0.20 with `clearanceTested: false`, WhatsApp number empty, customer screen off.
- Fused export is refused while any part is loose.
- Never write "BambuStudio" as the 3MF's Application.

## Review Focus

1. Empty text, spaces or blank lines only: an empty preview and disabled export, no error. (Task 4)
2. Emoji or characters no font has: a warning naming them, left out of the model, never a box. (Task 3)
3. A cut-off link, a non-design file, or a design from a newer version: a clear message, and the current design stays. (Task 2)
4. Fast typing or a long paste: the newest text wins and controls stay usable. (Task 7)
5. Invisible direction marks and Arabic-Indic digits: correct order and no false "missing character" warning. (Task 3)

---

### Task 1: Project, config and fonts

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `config/print.ts`, `scripts/fetch-fonts.mjs`, `core/fonts/catalog.ts`, `core/fonts/coverage.json` (generated), `public/fonts/<id>/*`; Test `tests/fonts.test.ts`

**Produces:**
- `FontEntry { id; name; script: 'arabic'|'latin'; style: 'naskh'|'ruqaa'|'kufi'|'display'|'script'|'serif'|'sans'; file; variations?: Record<string, number> }`, `FONTS: FontEntry[]`, `fontById(id): FontEntry`
- `covers(fontId, codePoint): boolean`, `suggestFallback(fontId, codePoints): string | null`
- `PRINT` from `config/print.ts`

- [ ] Test: at least 15 fonts per script; every style present; each file exists, starts with a TrueType/OpenType tag, and has a licence file containing "Open Font License"; every Arabic font covers منصور and أحلام.
- [ ] Run `npx vitest run tests/fonts.test.ts`, expect failure; add the fetch script (pinned google/fonts commit) and catalog; run again, expect pass; commit.

### Task 2: Design file and link

**Files:** Create `core/design.ts`, `core/share.ts`; Test `tests/design.test.ts`, `tests/fixtures/design-v1.json`

**Produces:**
- `Design { version: 1; name; items: TextItem[]; mode: 'fused'; hold: 'backing'|'bridges'|'none'; backing: {margin; thickness; color}; bridge: {width; heightRatio} }`
- `TextItem { id; text; fontId; fallbackFontId: string|null; size; color; x; y; rotation; height; letterSpacing; lineSpacing; align: 'start'|'center'|'end'; direction: 'auto'|'rtl'|'ltr'; thicken; fillGaps }`
- `newDesign(): Design`, `parseDesign(json: string): Design` (throws `DesignError` with `code: 'not-a-design'|'newer-version'|'damaged'`), `serializeDesign(d): string`
- `encodeLink(d): string` (starts `d=`), `decodeLink(hash): Design`

- [ ] Tests: round trip by file and by link is deep-equal for all seven sample texts; the v1 fixture opens; a truncated link throws `damaged`; `{}` throws `not-a-design`; `version: 999` throws `newer-version`; out-of-range numbers are clamped. Fail, implement, pass, commit.

### Task 3: Text to outlines

**Files:** Create `core/text/bidi.ts`, `core/text/shape.ts`, `core/text/outline.ts`, `core/text/layout.ts`, `core/fonts/store.ts`; Test `tests/text.test.ts`

**Produces:**
- `visualRuns(line, direction): Run[]` with `Run { text; start; level; rtl; script: 'Arab'|'Latn' }`, left to right
- `FontStore(load: (file: string) => Promise<ArrayBuffer>)`, `.get(fontId): Promise<LoadedFont>`
- `layoutItem(item, store): Promise<{ glyphs: PlacedGlyph[]; paths: PathsD; missing: string[] }>`, ink centred on 0,0
- `PlacedGlyph { fontId; glyphId; char; cluster; line; x; y; rtl }`

- [ ] Tests: "Ahmed أحمد 2027" matches the Unicode order (Ahmed, 2027, أحمد from left to right) and with `direction: 'rtl'` the reverse blocks; م ن ص و in منصور use joined forms (glyph ids differ from the isolated letters) and و does not join to ر; joined neighbours' outlines overlap in every Arabic font; tashkeel marks sit over their own letter; a fallback font keeps the whole word in one font; emoji and "\u200F" behave as in Review Focus 2 and 5; letter spacing never pulls joined letters apart. Fail, implement, pass, commit.

### Task 4: Outlines to one piece

**Files:** Create `core/geom/poly.ts`, `core/geom/connect.ts`, `core/geom/checks.ts`; Test `tests/geom.test.ts`

**Produces:**
- `union`, `subtract`, `intersect`, `offset(paths, d)`, `regions(paths): PathsD[]`, `bounds(paths)`
- `bridge(paths, width): { bridges: PathsD; count: number }` (shortest links, minimum spanning tree), `backing(paths, margin): PathsD`
- `thinSpots(paths, min): PathsD`, `narrowGaps(paths, min): PathsD`, `thickenNeeded(paths, min): number`

- [ ] Tests: منصور and أحلام have loose parts before and one region after bridging or backing; a 0.5 mm bar is thin and a 1.0 mm bar is not at a 0.8 limit; `thickenNeeded` clears the warning; two bars 0.2 mm apart are a narrow gap; empty input returns empty. Fail, implement, pass, commit.

### Task 5: Solids

**Files:** Create `core/solid/manifold.ts`, `core/solid/fused.ts`, `core/build.ts`; Test `tests/build.test.ts`

**Produces:**
- `buildDesign(design, ctx): Promise<BuildResult>` with `BuildResult { parts: Part[]; solid: MeshData|null; size; volume; warnings: Warning[]; exportable }`, `Part { name; color; mesh: MeshData }`, `MeshData { positions: Float32Array; indices: Uint32Array }`
- `Warning { kind; level: 'error'|'warn'; itemId?; detail; spots: PathsD; fixes: Fix[] }`, `applyFix(design, fix): Design`

- [ ] Tests, for all seven samples, both holding methods and a Naskh, Ruqaa and Kufi font: every part and the whole solid are closed (each edge shared by exactly two triangles, positive volume), the solid is exactly one piece, colour parts do not overlap, and their volumes add up to the solid's. Overlapping منصور + أحلام at different heights keep both tops. `hold: 'none'` with loose parts is not exportable, and its fix makes it so. Fail, implement, pass, commit.

### Task 6: Export

**Files:** Create `core/export/stl.ts`, `core/export/threemf.ts`, `core/export/summary.ts`; Test `tests/export.test.ts`

**Produces:** `toStl(mesh): Uint8Array`, `to3mf(result, name): Uint8Array`, `printSummary(design, result): Summary`

3MF: one object of components, one component per colour, `m:colorgroup` colours on each part, plus `Metadata/model_settings.config` with a filament number per part.

- [ ] Tests: lib3mf opens the file in strict mode with no warnings and reports one build item, one part per colour and manifold meshes; names with `&`, `<` and Arabic survive; STL triangle count and volume match; summary size, volume and colours match the build. Fail, implement, pass, commit.
- [ ] Slice one exported file with PrusaSlicer's command line as an outside check; record the result in the stage note.

### Task 7: Maker screen

**Files:** Create `index.html`, `worker/geometry.worker.ts`, `ui/engine.ts`, `ui/main.tsx`, `ui/maker/*.tsx`, `ui/preview/Scene.tsx`, `ui/styles.css`; Test `e2e/maker.spec.ts`

- [ ] Worker answers only the newest request. Font picker previews the user's text in every font. Warnings highlight on the model with one-tap fixes. Export buttons for 3MF, STL, PNG and design file; copy link; open file. Unsent work survives a reload.
- [ ] Playwright: type text and see the size change; open the picker and choose a font; apply a fix; download each file; reopen a link identically; a broken link shows a message; typing quickly ends on the last text. Save screenshots of every sample to `screenshots/stage-1/`. Fail, implement, pass, commit.

### Task 8: Deploy and hand over

**Files:** Create `.github/workflows/deploy.yml`, `README.md`, `CLAUDE.md`

- [ ] Workflow: install, type-check, unit tests, build, browser tests, then publish to Pages. Push to `main`, confirm the run, write the "try this" note.
