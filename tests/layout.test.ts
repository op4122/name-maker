import { beforeAll, describe, expect, it } from 'vitest';
import { PRINT } from '../config/print.ts';
import { buildDesign } from '../core/build.ts';
import { newItem, type Design } from '../core/design.ts';
import { applyFix } from '../core/fixes.ts';
import { areaOf, boundsOf, intersect, transform, union, type Polygons } from '../core/geom/poly.ts';
import { covered, readable } from '../core/layout/cover.ts';
import { suggestLayouts } from '../core/layout/suggest.ts';
import { loadManifold, type ManifoldLib } from '../core/solid/manifold.ts';
import { layoutItem } from '../core/text/layout.ts';
import { store } from './helpers.ts';
import { pair } from './samples.ts';

let lib: ManifoldLib;
beforeAll(async () => {
  lib = await loadManifold();
});
const build = (d: Design) => buildDesign(d, { store, manifold: lib });
const square = (x: number, y: number, w: number, h: number): Polygons => [
  [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }],
];

describe('one item covering another', () => {
  const low = { paths: square(0, 0, 100, 10), height: 4 };

  it('measures how much of the lower item is hidden', () => {
    const [cover] = covered([low, { paths: square(0, 0, 20, 10), height: 6 }]);
    expect(cover!.share).toBeCloseTo(0.2, 3);
    expect(areaOf(cover!.spots)).toBeCloseTo(200, 1);
    expect(readable([low, { paths: square(0, 0, 20, 10), height: 6 }])).toBe(true);
    expect(readable([low, { paths: square(0, 0, 60, 10), height: 6 }])).toBe(false);
  });

  it('adds up what several items hide, without counting an overlap twice', () => {
    const items = [low, { paths: square(0, 0, 20, 10), height: 6 }, { paths: square(10, 0, 20, 10), height: 8 }];
    expect(covered(items)[0]!.share).toBeCloseTo(0.3, 3);
  });

  it('notices a hidden dot, although it is a tiny part of the name', () => {
    const name = { paths: [...square(0, 0, 100, 10), ...square(50, 14, 4, 4)], height: 4 };
    const over = { paths: square(48, 13, 8, 8), height: 6 };
    expect(covered([name, over])[0]!.share).toBeLessThan(0.05);
    expect(readable([name, over])).toBe(false);
  });

  it('ignores the taller item, and items of equal height, which merge instead', () => {
    expect(covered([low, { paths: square(0, 0, 90, 10), height: 6 }])).toHaveLength(1);
    expect(covered([low, { paths: square(0, 0, 90, 10), height: 4 }])).toHaveLength(0);
  });
});

describe('the covered warning', () => {
  it('appears when a name is hard to read, and its fix clears it', async () => {
    const d = pair();
    const hidden: Design = { ...d, items: d.items.map((i) => ({ ...i, x: 0, y: 0 })) };
    const before = await build(hidden);
    const w = before.warnings.find((x) => x.kind === 'covered')!;
    expect(w).toMatchObject({ level: 'warn', itemId: 'a' });
    expect(w.count).toBeGreaterThan(PRINT.limits.maxCovered * 100);
    expect(areaOf(w.spots)).toBeGreaterThan(0);
    const after = await build(applyFix(hidden, w.fixes[0]!));
    expect(after.warnings.filter((x) => x.kind === 'covered' || x.kind === 'same-height')).toEqual([]);
    expect(after.exportable).toBe(true);
  });

  it('stays away from the sample pair', async () => {
    expect((await build(pair())).warnings.map((w) => w.kind)).not.toContain('covered');
  });
});

describe.each(['cairo', 'amiri', 'arefruqaa', 'reemkufi'])('suggested layouts in %s', (fontId) => {
  const texts = ['منصور', 'أحلام', '2027'];
  const layouts = async (count: number) => {
    const items = texts.slice(0, count).map((text, i) => ({ ...newItem(`t${i + 1}`), text, fontId }));
    const outlines = await Promise.all(items.map(async (i) => ({ id: i.id, height: i.height, paths: (await layoutItem(i, store)).paths })));
    return { items, outlines, list: suggestLayouts(outlines) };
  };

  it.each([2, 3])('are readable and print as one piece with %i names', async (count) => {
    const { items, outlines, list } = await layouts(count);
    expect(list.map((l) => l.id)).toEqual(count === 2 ? ['overlap', 'cross', 'stack', 'row'] : ['overlap', 'stack', 'row']);
    for (const { id, placements } of list) {
      expect(placements.map((p) => p.itemId)).toEqual(items.map((i) => i.id));
      const placed = placements.map((p, i) => ({ height: p.height, paths: transform(outlines[i]!.paths, p.x, p.y, p.rotation) }));
      expect(readable(placed), id).toBe(true);
      const box = boundsOf(placed.flatMap((p) => p.paths))!;
      expect(Math.abs(box.minX + box.maxX)).toBeLessThan(0.5);
      expect(Math.abs(box.minY + box.maxY)).toBeLessThan(0.5);

      const base = pair(fontId);
      const design = applyFix({ ...base, items }, { type: 'place', layout: id, placements });
      const result = await build(design);
      expect(result.exportable, id).toBe(true);
      expect(result.warnings.map((w) => w.kind)).not.toContain('same-height');
      expect(result.warnings.map((w) => w.kind)).not.toContain('covered');
    }
  });

  it('really overlap where they say so, and save space', async () => {
    const { outlines, list } = await layouts(2);
    const at = (id: string) => list.find((l) => l.id === id)!.placements.map((p, i) => transform(outlines[i]!.paths, p.x, p.y, p.rotation));
    const [a, b] = at('overlap');
    expect(areaOf(intersect(a!, b!))).toBeGreaterThan(5);
    const tall = (s: Polygons[]) => {
      const box = boundsOf(union(s.flat()))!;
      return box.maxY - box.minY;
    };
    expect(tall(at('overlap'))).toBeLessThan(tall(at('stack')));
    const [c, d] = at('stack');
    expect(areaOf(intersect(c!, d!))).toBe(0);
  });
});

it('keeps every letter of an overlapped name easy to read', async () => {
  for (const [fontId, texts] of [['montserrat', ['Ahmed', 'Sara']], ['cairo', ['منصور', 'أحلام', '2027']]] as const) {
    const items = await Promise.all(
      texts.map(async (text, i) => ({ id: String(i), height: 4, paths: (await layoutItem({ ...newItem('a'), text, fontId }, store)).paths })),
    );
    const { placements } = suggestLayouts(items).find((l) => l.id === 'overlap')!;
    const covers = covered(placements.map((p, i) => ({ height: p.height, paths: transform(items[i]!.paths, p.x, p.y, p.rotation) })));
    for (const c of covers) expect(c.worstPiece).toBeLessThan(0.16);
  }
});

it('suggests nothing for a single name', () => {
  expect(suggestLayouts([{ id: 'a', height: 4, paths: square(0, 0, 10, 10) }])).toEqual([]);
  expect(suggestLayouts([])).toEqual([]);
});
