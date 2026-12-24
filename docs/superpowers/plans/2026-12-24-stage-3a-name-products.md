# Stage 3a: name products

**Goal:** pick a product, type the name, and get a sensible model: name stand, two-language stand,
initial with a name, keychain.

**Approach:** a product is a starting point plus one extra shape. `core/products/start.ts` fills in
fonts, sizes, heights and colours as one undoable edit. `core/products/ring.ts` and `stand.ts` add
the ring or the foot to the outlines before the solids are made, so a fused model stays one piece.
All of it prints flat, without supports.

## Shapes

- **Outline (any product):** a rim around the letters in its own colour, between backing and letters.
- **Ring:** 5.5 mm hole, 3 mm wall. On top it sits straight above the centre of mass, at a side it sits
  level with it, so the piece hangs level. The hole never cuts a letter.
- **Stand, with a foot:** a wall along the lower edge, 30 to 50 mm high while printing, becomes the foot
  when the piece is stood up. It reaches along the edge until the centre of mass is well over it. The backing is filled down to the foot, behind the letters, so no letter or
  dot is hidden.
- **Stand, flat edge:** the lowest 1 mm is cut straight and the letters stand on their own.
- **Tipping:** worked out from the centre of mass and the area it stands on. Under 8 degrees it warns
  and offers a deeper foot. It assumes an even fill, so it is a guide and not a promise.

## Review focus

1. A ring above a valley between letters must still reach the body, in one piece. (Task 2)
2. A letter that hangs far below the rest, or a tail far to one side, must not get a tall wall. (Task 3)
3. A product change keeps the user's texts, and one undo brings everything back. (Task 4)
4. Longer names retyped into a chosen layout stay in that layout until the user moves something by
   hand (`arrange` in the design). Opening a saved design never rearranges it. (Task 5)

## Tasks

1. Design version 4: `product { kind, ring, foot }`, `outline` and `arrange`. Upgrade step, fixtures, links.
   `centreOfMass(layers)` in `core/solid/mass.ts`, checked against manifold's volume.
2. Outline and ring. Tests: hole size, wall, hangs level within 0.1 degrees, one piece, hole clear of letters,
   for every sample in four fonts and all three places.
3. Stand. Tests: flat contact, nothing below the floor, dots still visible, tipping angle, the fix works.
4. Product starts and the `across` layout for an initial. Tests: every start builds as one piece
   with no error for Arabic, English and both.
5. Screen: product tiles, settings, layout that follows typing. Browser tests and pictures.
6. Full tests, review, push, "try this" note.
