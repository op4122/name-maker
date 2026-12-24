import { describe, expect, it } from 'vitest';
import { newItem } from '../core/design.ts';
import { narrowGaps, thickenNeeded, thinSpots } from '../core/geom/checks.ts';
import { backing, bridge } from '../core/geom/connect.ts';
import { areaOf, boundsOf, closeGaps, offset, regions, subtract, transform, union, type Polygons } from '../core/geom/poly.ts';
import { layoutItem } from '../core/text/layout.ts';
import { SAMPLE_TEXTS } from './samples.ts';
import { store } from './helpers.ts';

const box = (x: number, y: number, w: number, h: number): Polygons => [
  [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ],
];
const textPaths = async (text: string, fontId = 'cairo') => (await layoutItem({ ...newItem('a'), text, fontId }, store)).paths;
const samples = Object.entries(SAMPLE_TEXTS);

describe('separate pieces', () => {
  it('counts the loose parts of a name', async () => {
    // منصو with its dot apart, and ر.
    expect(regions(await textPaths('منصور'))).toHaveLength(3);
    // The hamza, the alef, حلا and م.
    expect(regions(await textPaths('أحلام'))).toHaveLength(4);
  });

  it('keeps a hole with its outline, and a shape inside a hole apart', () => {
    const ring = subtract(box(0, 0, 10, 10), box(2, 2, 6, 6));
    const parts = regions(union(ring, box(4, 4, 2, 2)));
    expect(parts.map((p) => p.length).sort()).toEqual([1, 2]);
  });
});

describe('bridges', () => {
  it.each(samples)('%s becomes one piece', async (_, text) => {
    const paths = await textPaths(text);
    const { bridges, count } = bridge(paths, 2);
    expect(count).toBe(regions(paths).length - 1);
    expect(regions(union(paths, bridges.flat()))).toHaveLength(1);
  });

  it('links nearest neighbours with bars of the width asked for', () => {
    const { bridges, count } = bridge([...box(0, 0, 10, 10), ...box(13, 0, 10, 10), ...box(26, 0, 10, 10)], 2);
    expect(count).toBe(2);
    const added = subtract(union(bridges.flat()), [...box(0, 0, 10, 10), ...box(13, 0, 10, 10), ...box(26, 0, 10, 10)]);
    expect(areaOf(added)).toBeCloseTo(2 * 3 * 2, 1);
  });

  it('adds nothing to a single piece or to nothing', () => {
    expect(bridge(box(0, 0, 5, 5), 2)).toEqual({ bridges: [], count: 0 });
    expect(bridge([], 2)).toEqual({ bridges: [], count: 0 });
  });

  it('adds no bar between pieces that something else already holds', () => {
    const row = [...box(0, 0, 10, 10), ...box(13, 0, 10, 10), ...box(26, 0, 10, 10), ...box(39, 0, 10, 10)];
    const middle = (piece: Polygons): boolean => boundsOf(piece)!.minX > 10 && boundsOf(piece)!.minX < 30;
    expect(bridge(row, 2, middle).count).toBe(2);
    expect(bridge(row, 2, () => true).count).toBe(0);
  });

  it('joins shapes that only touch at a corner', () => {
    const corner = [...box(0, 0, 5, 5), ...box(5, 5, 5, 5)];
    expect(regions(union(corner, bridge(corner, 2).bridges.flat()))).toHaveLength(1);
  });
});

describe('backing', () => {
  it.each(samples)('%s gets one plate that reaches past every edge', async (_, text) => {
    const paths = await textPaths(text);
    const plate = backing(paths, 3);
    expect(regions(plate)).toHaveLength(1);
    expect(plate).toHaveLength(1);
    expect(areaOf(subtract(offset(paths, 2.9), plate))).toBeLessThan(0.01);
    const a = boundsOf(paths)!;
    const b = boundsOf(plate)!;
    expect(a.minX - b.minX).toBeCloseTo(3, 1);
  });

  it('is empty for empty text', () => {
    expect(backing([], 3)).toEqual([]);
  });
});

describe('thin strokes and narrow gaps', () => {
  it('flags a stroke under the limit and not one over it', () => {
    expect(thinSpots(box(0, 0, 20, 0.5), 0.8)).toHaveLength(1);
    expect(thinSpots(box(0, 0, 20, 1), 0.8)).toEqual([]);
  });

  it('flags a thin neck between two solid parts', () => {
    const dumbbell = union([...box(0, 0, 5, 5), ...box(5, 2.3, 4, 0.4), ...box(9, 0, 5, 5)]);
    expect(thinSpots(dumbbell, 0.8)).toHaveLength(1);
  });

  it('ignores sharp corners and short pointed tips', () => {
    const wedge: Polygons = [[{ x: 0, y: 0 }, { x: 0, y: 4 }, { x: 10, y: 2 }]];
    expect(thinSpots(wedge, 0.8)).toEqual([]);
  });

  it('works out how much thickening clears the warning', () => {
    const bar = box(0, 0, 20, 0.5);
    const by = thickenNeeded(bar, 0.8)!;
    expect(by).toBeGreaterThanOrEqual(0.15);
    expect(by).toBeLessThanOrEqual(0.2);
    expect(thinSpots(offset(bar, by), 0.8)).toEqual([]);
    expect(thickenNeeded(box(0, 0, 20, 3), 0.8)).toBe(0);
  });

  it('flags and closes a narrow gap', () => {
    const bars = [...box(0, 0, 3, 20), ...box(3.2, 0, 3, 20)];
    expect(narrowGaps(bars, 0.4)).toHaveLength(1);
    expect(narrowGaps(closeGaps(bars, 0.4), 0.4)).toEqual([]);
    expect(narrowGaps([...box(0, 0, 3, 20), ...transform(box(0, 0, 3, 20), 3.6, 0)], 0.4)).toEqual([]);
  });

  it('ignores the end of a notch in a large letter, but not a deep one, a hole or a gap between letters', async () => {
    // A block with a wedge cut out of it from above: 6 mm deep and 1.4 mm wide at the top.
    const notched: Polygons = [[{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 10.7, y: 20 }, { x: 10, y: 14 }, { x: 9.3, y: 20 }, { x: 0, y: 20 }]];
    expect(narrowGaps(notched, 0.4, 40)).toEqual([]);
    expect(narrowGaps(notched, 0.4, 10)).toHaveLength(1);
    const slot = subtract(box(0, 0, 20, 20), box(10, 10, 0.3, 10));
    expect(narrowGaps(slot, 0.4, 40)).toHaveLength(1);
    const hole = subtract(box(0, 0, 20, 20), box(10, 10, 0.3, 2));
    expect(narrowGaps(hole, 0.4, 40)).toHaveLength(1);
    const between = [...box(0, 0, 3, 2), ...box(3.2, 0, 3, 2)];
    expect(narrowGaps(between, 0.4, 40)).toHaveLength(1);
  });

  it('finds nothing to report in ordinary names in the script fonts of a two-language stand', async () => {
    for (const [text, fontId, size] of [['Layla', 'pacifico', 38], ['Mohammed', 'pacifico', 38], ['Fatima', 'pacifico', 76], ['سارة', 'arefruqaa', 38]] as const) {
      const { paths } = await layoutItem({ ...newItem('a'), text, fontId, size }, store);
      expect(narrowGaps(paths, 0.4, size), text).toEqual([]);
    }
  });

  it('finds real trouble only in thin fonts', async () => {
    expect(thinSpots(await textPaths('منصور', 'cairo'), 0.8)).toEqual([]);
    const thin = (await layoutItem({ ...newItem('a'), text: 'Ahmed', fontId: 'greatvibes', size: 20 }, store)).paths;
    expect(thinSpots(thin, 0.8).length).toBeGreaterThan(0);
  });

  it('accepts empty input', () => {
    expect(thinSpots([], 0.8)).toEqual([]);
    expect(narrowGaps([], 0.4)).toEqual([]);
    expect(thickenNeeded([], 0.8)).toBe(0);
  });
});
