import { describe, expect, it } from 'vitest';
import { fingerprint, newDesign, newItem, type Design, type TextItem } from '../core/design.ts';
import { addItem, removeItem } from '../ui/maker/items.ts';
import { fromBed, grabbed, inside, itemAt, toBed } from '../ui/preview/grab.ts';
import type { PreviewItem } from '../worker/protocol.ts';

const item = (change: Partial<TextItem>): TextItem => ({ ...newItem('a'), text: 'x', ...change });
const square = (r: number) => [[{ x: -r, y: -r }, { x: r, y: -r }, { x: r, y: r }, { x: -r, y: r }]];
const built = (id: string, r: number, top: number): PreviewItem => ({
  id, paths: square(r), box: { minX: -r, maxX: r, minY: -r, maxY: r }, x: 0, y: 0, rotation: 0, size: 40, top,
});

describe('grabbing names on the model', () => {
  it('places an outline on the bed, and finds the way back', () => {
    const at = item({ x: 10, y: 5, rotation: 90, size: 80 });
    const p = toBed({ x: 3, y: 0 }, at, 40);
    expect(p.x).toBeCloseTo(10);
    expect(p.y).toBeCloseTo(11);
    expect(fromBed(p, at, 40).x).toBeCloseTo(3);
    expect(fromBed(p, at, 40).y).toBeCloseTo(0);
  });

  it('sees holes as empty', () => {
    const ring = [...square(10), ...square(5)];
    expect(inside(ring, { x: 7, y: 0 })).toBe(true);
    expect(inside(ring, { x: 0, y: 0 })).toBe(false);
    expect(inside(ring, { x: 20, y: 0 })).toBe(false);
  });

  it('picks the taller name where two cross, and forgives a near miss', () => {
    const items = [item({ id: 'a' }), item({ id: 'b', x: 8 })];
    const both = [built('a', 10, 6), built('b', 10, 8)];
    const point = (x: number, y = 0) => () => ({ x, y });
    expect(itemAt(both, items, point(5), 1)).toBe('b');
    expect(itemAt(both, items, point(-5), 1)).toBe('a');
    expect(itemAt(both, items, point(-10.8), 1)).toBe('a');
    expect(itemAt(both, items, point(-13), 1)).toBeNull();
  });

  it('moves, turns and resizes from where the drag began', () => {
    const start = item({ x: 10, y: 20, size: 40 });
    expect(grabbed({ kind: 'move', start, from: { x: 1, y: 1 } }, { x: 4.04, y: -1 })).toEqual({ x: 13, y: 18 });
    expect(grabbed({ kind: 'turn', start, from: { x: 10, y: 40 } }, { x: 30, y: 20.5 })).toEqual({ rotation: -90 });
    expect(grabbed({ kind: 'turn', start, from: { x: 30, y: 20 } }, { x: 30, y: 23.6 })).toEqual({ rotation: 10 });
    expect(grabbed({ kind: 'size', start, from: { x: 20, y: 20 } }, { x: 25, y: 20 })).toEqual({ size: 60 });
  });

  it('stays inside the limits, and keeps angles within half a turn', () => {
    const start = item({ rotation: 170 });
    expect(grabbed({ kind: 'turn', start, from: { x: 10, y: 0 } }, { x: 0, y: 10 })).toEqual({ rotation: -100 });
    expect(grabbed({ kind: 'size', start, from: { x: 10, y: 0 } }, { x: 0, y: 0 })).toEqual({ size: 5 });
    expect(grabbed({ kind: 'move', start, from: { x: 0, y: 0 } }, { x: 9999, y: 0 })).toMatchObject({ x: 1000 });
  });
});

describe('adding and removing names', () => {
  const one: Design = { ...newDesign(), items: [item({ id: 't1', fontId: 'amiri', y: 3 })] };

  it('adds a name under the others, in the same font and another colour', () => {
    const { design, id } = addItem(one, [built('t1', 10, 6)], 't1');
    const added = design.items[1]!;
    expect(added).toMatchObject({ id, text: '', fontId: 'amiri', size: 40 });
    expect(added.y).toBeLessThan(-7);
    expect(added.color).not.toBe(one.items[0]!.color);
    expect(added.height).toBeGreaterThan(one.items[0]!.height);
    expect(new Set(design.items.map((i) => i.id)).size).toBe(2);
  });

  it('removes a name, but never the last one', () => {
    const { design, id } = addItem(one, [], 't1');
    expect(fingerprint(removeItem(design, id))).toBe(fingerprint(one));
    expect(removeItem(one, 't1')).toBe(one);
  });
});
