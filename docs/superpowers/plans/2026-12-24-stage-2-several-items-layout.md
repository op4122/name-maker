# Stage 2: several items and layout

**Goal:** the maker combines names in one design, gets overlapping layouts suggested, adjusts them
on the model, and never loses work.

**Approach:** layout and readability live in `core/layout/`, pure and tested without a browser. The
worker sends each item's outline with the preview, so the screen can show what is being dragged at
once while the solid follows. Undo works on whole designs, because a design is one plain object.

## Review focus

1. A small part hidden by another name, such as a dot, changes the letter even though the covered
   area is tiny. It must warn. (Task 1)
2. A suggested layout is always readable by the same rule that warns, and builds as one piece. (Task 1)
3. A web font, a damaged file or a huge file is refused with a reason. (Task 2)
4. A design with an uploaded font opens on a device that never had the font. A link cannot carry
   it, so the app says so instead of making a link that opens wrong. (Task 2)
5. One drag or one stretch of typing is one undo step. Opening a design can be undone. (Task 3)
6. Full or blocked browser storage is reported and never breaks editing. (Task 3)
7. Everything that can be dragged can also be typed, for keyboards. (Task 4)

## Task 1: layouts and readability

`core/layout/cover.ts`: `covered(shapes): Cover[]` with `{ index, share, hidden, spots }`.
`core/layout/suggest.ts`: `suggestLayouts(items: { id, paths, height }[]): Layout[]` with
`Layout { id: 'overlap'|'cross'|'stack'|'row'; placements: Placement[] }`,
`Placement { itemId; x; y; rotation; height }`. Fix `{ type: 'place'; placements }`.

- [ ] Tests: covering a dot warns; covering under the limit does not; same-height items are not
  "covered"; for the pair in four fonts every suggestion is readable, inside the limits, and builds
  as one piece; overlapping is shorter than stacked; the fix clears the warning.

## Task 2: uploaded fonts

Design version 3 adds `fonts: { id; name; data }[]`, holding only fonts the items use.
`core/fonts/upload.ts`: `readUpload(name, bytes): UploadedFont`, throws `UploadError` with
`'web-font' | 'collection' | 'not-a-font' | 'too-big'`.

- [ ] Tests: TTF and OTF open and build a closed solid; each refusal; round trip by file; version 2
  opens; unused fonts are dropped; `linkProblem(design)` reports an uploaded font.

## Task 3: undo and saved designs

`ui/maker/history.ts`: `History { past; present; future; key; at }`, `change`, `undo`, `redo`.
`ui/maker/library.ts` (IndexedDB): draft, saved designs with a picture, uploaded fonts.

- [ ] Tests: grouping by field and time; redo is dropped by a new change; limit of 100 steps.
  Browser: save, reload, reopen, delete and undo the delete.

## Task 4: on screen

Item chips with add and remove, layout suggestions as small drawings, box with handles to move,
turn and scale, position fields, font upload, undo and redo with Ctrl/Cmd+Z.

- [ ] Browser tests: add a name; drag moves it and is one undo step; turn; scale; each suggestion
  applies; upload a font. Pictures of every suggested layout.

## Task 5: hand over

Full tests here and on GitHub, self-review, push, "try this" note.
