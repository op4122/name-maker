import { beforeAll, describe, expect, it } from 'vitest';
import { PRINT } from '../config/print.ts';
import { buildDesign, type BuildResult } from '../core/build.ts';
import { backedBy, newDesign, newItem, parseDesign, serializeDesign, type Design } from '../core/design.ts';
import { printSummary } from '../core/export/summary.ts';
import { applyFix } from '../core/fixes.ts';
import { areaOf, boundsOf, intersect, transform, type Polygons } from '../core/geom/poly.ts';
import { follow } from '../core/layout/follow.ts';
import { suggestLayouts } from '../core/layout/suggest.ts';
import { addRing } from '../core/products/ring.ts';
import { lowerEdge, tipAngle } from '../core/products/stand.ts';
import { retype, startOf, startProduct, type StartId } from '../core/products/start.ts';
import { loadManifold, type ManifoldLib } from '../core/solid/manifold.ts';
import { massOf } from '../core/solid/mass.ts';
import { piecesOf } from '../core/solid/pieces.ts';
import { store } from './helpers.ts';
import { as, measure } from './product-samples.ts';
import { pair, single } from './samples.ts';
import { expectSound } from './solids.ts';

let lib: ManifoldLib;
beforeAll(async () => {
  lib = await loadManifold();
});
const build = (d: Design): Promise<BuildResult> => buildDesign(d, { store, manifold: lib });
const box = (x: number, y: number, w: number, h: number): Polygons => [
  [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }],
];
const keepsWhole = (r: BuildResult): void => expectSound(lib, r);

describe('counting pieces', () => {
  it('joins layers that share an area at some height, and nothing else', () => {
    const low = { name: 'a', color: '#000000', paths: box(0, 0, 10, 10), top: 2 };
    const on = (x: number, bottom: number) => ({ ...low, paths: box(x, 0, 10, 10), bottom, top: bottom + 2 });
    expect(piecesOf([low])).toBe(1);
    expect(piecesOf([low, on(5, 2)])).toBe(1);
    expect(piecesOf([low, on(5, 3)])).toBe(2);
    expect(piecesOf([low, on(10, 2)])).toBe(2);
    expect(piecesOf([low, on(20, 0)])).toBe(2);
    expect(piecesOf([low, on(20, 0), { ...low, paths: box(8, 0, 14, 10), bottom: 2, top: 4 }])).toBe(1);
  });
});

describe('centre of mass', () => {
  it('counts overlapping layers once', () => {
    const m = massOf([{ paths: box(0, 0, 10, 10), top: 2 }, { paths: box(0, 0, 5, 10), top: 4 }]);
    expect(m.volume).toBeCloseTo(300);
    expect(m.x).toBeCloseTo((200 * 5 + 100 * 2.5) / 300);
    expect(m.y).toBeCloseTo(5);
    expect(m.z).toBeCloseTo((200 * 1 + 100 * 3) / 300);
  });

  it('counts a layer only from where it begins', () => {
    const m = massOf([{ paths: box(0, 0, 10, 10), top: 2 }, { paths: box(20, 0, 10, 10), bottom: 4, top: 8 }]);
    expect(m.volume).toBeCloseTo(600);
    expect(m.x).toBeCloseTo((200 * 5 + 400 * 25) / 600);
    expect(m.z).toBeCloseTo((200 * 1 + 400 * 6) / 600);
  });

  it('leaves holes empty', () => {
    const hole = box(6, 0, 4, 10).map((p) => [...p].reverse());
    expect(massOf([{ paths: [...box(0, 0, 10, 10), ...hole], top: 1 }]).x).toBeCloseTo(3);
  });
});

describe('keychain ring', () => {
  const ring = { place: 'top' as const, hole: 5.5, wall: 3 };

  it('cuts a round hole of the set size, with the set wall around it', () => {
    const body = box(-20, 0, 40, 10);
    const { paths, centre } = addRing(body, { x: 3, y: 5 }, ring);
    expect(centre.x).toBeCloseTo(3);
    const hole = box(centre.x - 2.7, centre.y - 0.05, 5.4, 0.1);
    expect(areaOf(intersect(paths, hole))).toBeLessThan(0.01);
    const across = boundsOf(intersect(paths, box(-50, centre.y + 1, 100, 40)))!;
    expect(across.maxY - centre.y).toBeCloseTo(2.75 + 3, 1);
    expect(areaOf(intersect(paths, body))).toBeGreaterThan(10);
  });

  it('reaches down to the body when it sits above a valley', () => {
    const body = [...box(-20, 0, 40, 6), ...box(-20, 5, 9, 25), ...box(11, 5, 9, 25)];
    const { paths, centre } = addRing(body, { x: 0, y: 8 }, ring);
    expect(centre.y).toBeGreaterThan(6);
    expect(areaOf(intersect(paths, box(-20, 0, 40, 6)))).toBeGreaterThan(10);
  });

  it('works without a backing too', async () => {
    keepsWhole(await build(as({ ...single('منصور'), hold: 'bridges' }, 'keychain')));
  });
});

describe('outline', () => {
  it('adds a rim in its own colour between backing and letters', async () => {
    const d = single('فيصل');
    const r = await build({ ...d, outline: { show: true, margin: 1.4, height: 1.2, color: '#1B1B1F' } });
    keepsWhole(r);
    expect(r.parts.map((p) => p.color)).toEqual([d.backing.color, '#1B1B1F', d.items[0]!.color]);
    const plain = await build(d);
    expect(r.size.x).toBeCloseTo(plain.size.x + 2.8, 0);
    expect(r.size.z).toBeCloseTo(plain.size.z);
  });
});

describe('stand', () => {
  it('fills down to the foot only where the body is near it', () => {
    // A long low bar, with an arm reaching far out to the right, high up.
    const body = [...box(0, 0, 40, 20), ...box(40, 15, 40, 5)];
    const { fill, from, to } = lowerEdge(body, 4);
    expect([from, to]).toEqual([0, 40]);
    expect(areaOf(fill)).toBeLessThan(0.01);
    const wavy = [...box(0, 0, 10, 20), ...box(10, 2, 20, 18), ...box(30, 0, 10, 20)];
    expect(areaOf(lowerEdge(wavy, 4).fill)).toBeCloseTo(40, 1);
  });

  it('knows when something falls over', () => {
    const area = [{ x: -20, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 30 }, { x: -20, z: 30 }];
    expect(tipAngle(area, { x: 0, z: 10 }, 40)).toBeCloseTo((Math.atan2(10, 40) * 180) / Math.PI);
    expect(tipAngle(area, { x: 25, z: 10 }, 40)).toBe(0);
    expect(tipAngle([{ x: 0, z: 0 }], { x: 0, z: 0 }, 40)).toBe(0);
  });

  it('never hides a letter or dot behind the foot', async () => {
    // The dot of ب hangs below everything else.
    const d = as(single('ب', 'cairo', 80), 'stand');
    const r = await build(d);
    const letters = r.parts.find((p) => p.color === d.items[0]!.color)!;
    const foot = r.foot!;
    expect(measure(letters.mesh).minY).toBeGreaterThan(foot.top);
  });

  it('cuts a straight edge when asked, and stands on it', async () => {
    const d = as(pair(), 'stand', { foot: { style: 'flat' } });
    const r = await build(d);
    keepsWhole(r);
    const { positions } = r.solid!;
    const ys = [...positions].filter((_, i) => i % 3 === 1);
    const low = Math.min(...ys);
    const xs = [...positions].filter((_, i) => i % 3 === 0 && Math.abs(positions[i + 1]! - low) < 0.01);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(3);
  });

  it('stands on the letters themselves when cut flat, not on the thin backing alone', async () => {
    const d = as({ ...single('Ahmed', 'poppins', 60), items: [{ ...newItem('t1'), text: 'Ahmed', fontId: 'poppins', size: 60, height: 25 }] }, 'stand', { foot: { style: 'flat' } });
    const r = await build(d);
    keepsWhole(r);
    const { positions } = r.solid!;
    const onFloor = [...positions].filter((_, i) => i % 3 === 2 && Math.abs(positions[i - 1]! - r.foot!.floor) < 0.01);
    expect(Math.max(...onFloor)).toBeCloseTo(r.size.z);
    expect(r.warnings.map((w) => w.kind)).not.toContain('tips');
  });

  it('warns when it would tip over, and the fix keeps it standing', async () => {
    const tall = as({ ...single('أ', 'cairo', 150), items: [{ ...newItem('a'), text: 'أحلام', size: 150, height: 2 }] }, 'stand', { foot: { depth: 8 } });
    const w = (await build(tall)).warnings.find((x) => x.kind === 'tips')!;
    expect(w.count).toBeLessThan(PRINT.limits.minTipAngle);
    const fixed = await build(applyFix(tall, w.fixes[0]!));
    expect(fixed.warnings.map((x) => x.kind)).not.toContain('tips');
    keepsWhole(fixed);
  });
});

describe('small feet', () => {
  const onFeet = (d: Design, under: Design['product']['foot']['under'] = []): Design => as(d, 'stand', { foot: { style: 'feet', depth: 35, under } });
  const lettersOn = (r: BuildResult): string => r.feet!.filter((f) => f.on).map((f) => f.text).join('');

  it('go under two letters far apart, and leave the rest of the edge free', async () => {
    const r = await build(onFeet(single('Ahmed', 'poppins', 48)));
    keepsWhole(r);
    expect(r.feet!.map((f) => f.text).join('')).toBe('Ahmed');
    expect(lettersOn(r)).toBe('Ad');
    expect(r.warnings.map((w) => w.kind)).not.toContain('tips');
    // Both legs of the A and the d. In between there is nothing at the floor.
    const { positions, indices } = r.solid!;
    const { floor } = r.foot!;
    const under: [number, number][] = [];
    for (let i = 0; i < indices.length; i += 3) {
      const at = [0, 1, 2].map((k) => indices[i + k]! * 3);
      if (at.every((p) => Math.abs(positions[p + 1]! - floor) < 1e-3)) under.push([Math.min(...at.map((p) => positions[p]!)), Math.max(...at.map((p) => positions[p]!))]);
    }
    const pads = [...new Set(under.map(([a]) => a.toFixed(1)))];
    expect(pads).toHaveLength(3);
    expect(Math.max(...under.map(([a, b]) => b - a))).toBeLessThan(25);
  });

  it('go where they are asked to, in reading order for Arabic too', async () => {
    const d = single('منصور', 'cairo', 48);
    const [item] = d.items;
    const r = await build(onFeet(d, [0, 2, 4].map((letter) => ({ item: item!.id, letter }))));
    keepsWhole(r);
    expect(r.feet!.map((f) => f.text)).toEqual(['م', 'ن', 'ص', 'و', 'ر']);
    expect(lettersOn(r)).toBe('مصر');
  });

  it('never cover a letter, and never take its colour', async () => {
    for (const [text, font] of [['بيان', 'cairo'], ['أحلام', 'amiri'], ['Yousef', 'pacifico']] as const) {
      const d = onFeet(single(text, font, 48));
      const r = await build(d);
      const plain = await build(as(d, 'plain'));
      const ink = (x: BuildResult) => x.parts.find((p) => p.color === d.items[0]!.color)!.mesh;
      expect(measure(ink(r)).minY, text).toBeCloseTo(measure(ink(plain)).minY, 3);
      expect(r.foot!.top, text).toBeLessThan(measure(ink(r)).minY + 0.6);
    }
  });

  it('always include the lowest letter, which would hover just above the floor otherwise', async () => {
    const d: Design = {
      ...newDesign(),
      items: [
        { ...newItem('t1'), text: 'أ', size: 110, height: 20 },
        { ...newItem('t2'), text: 'أحمد', size: 38, height: 10, y: 10, color: '#D9A441' },
      ],
    };
    const r = await build(onFeet(d));
    keepsWhole(r);
    expect(r.feet!.filter((f) => f.on).map((f) => `${f.item} ${f.text}`).sort()).toEqual(['t1 أ', 't2 أ', 't2 د']);
    expect(r.warnings.map((w) => w.kind)).not.toContain('tips');
  });

  it('cannot go under a letter that has another name below it', async () => {
    const [top, below] = [{ ...newItem('t1'), text: 'لين', y: 30 }, { ...newItem('t2'), text: 'Abdulrahman', height: 6 }];
    const r = await build(onFeet({ ...newDesign(), items: [top, below] }));
    expect(r.feet!.filter((f) => f.item === 't1').some((f) => f.free)).toBe(false);
    expect(r.feet!.filter((f) => f.item === 't2').every((f) => f.free)).toBe(true);
    keepsWhole(r);
  });

  it('warn when the chosen letters are all on one side, and offer to choose better ones', async () => {
    const d = onFeet(single('Ahmed', 'poppins', 48), [{ item: 'a', letter: 0 }]);
    const w = (await build(d)).warnings.find((x) => x.kind === 'tips')!;
    const choose = w.fixes.find((f) => f.type === 'foot' && f.choose)!;
    const fixed = applyFix(d, choose);
    expect(fixed.product.foot.under).toEqual([]);
    expect((await build(fixed)).warnings.map((x) => x.kind)).not.toContain('tips');
  });

  it('come with a depth that keeps them standing, whichever stand they are chosen for', async () => {
    const depths: number[] = [];
    for (const [text, font] of [['Ahmed', 'poppins'], ['وليد', 'cairo'], ['منصور', 'arefruqaa'], ['لين', 'cairo'], ['أحلام', 'amiri']] as const) {
      for (const product of ['stand', 'initial'] as const) {
        const { design } = startProduct(single(text, font), product);
        const { feetDepth } = await build(design);
        depths.push(feetDepth!);
        const r = await build(as(design, 'stand', { foot: { style: 'feet', depth: feetDepth! } }));
        keepsWhole(r);
        expect(r.warnings.map((w) => w.kind), `${text} ${product}`).not.toContain('tips');
        expect(r.feetDepth).toBeNull();
      }
    }
    expect(Math.min(...depths)).toBe(35);
    expect(Math.max(...depths)).toBeGreaterThan(35);
  });

  it('are offered when a flat edge is not enough, and everything offered helps', async () => {
    for (const [text, font] of [['منصور', 'cairo'], ['أحلام', 'arefruqaa'], ['Yousef', 'pacifico']] as const) {
      const d = as(single(text, font, 48), 'stand', { foot: { style: 'flat' } });
      const w = (await build(d)).warnings.find((x) => x.kind === 'tips')!;
      expect(w.fixes.map((f) => f.type === 'foot' && f.style), text).toEqual(['feet', 'plate']);
      for (const f of w.fixes) expect((await build(applyFix(d, f))).warnings.map((x) => x.kind), text).not.toContain('tips');
    }
  });

  it('are offered when a flat edge would cut a letter in two', async () => {
    // The lowest name hangs in front of the others without a backing, and its last letter ends in two thin feet.
    const d: Design = {
      ...newDesign(),
      backing: { ...newDesign().backing, margin: 1.8, thickness: 3 },
      items: [
        { ...newItem('t1'), text: 'زينب', fontId: 'marhey', size: 76, height: 5.3, y: 17.13 },
        { ...newItem('t2'), text: 'J.J.', fontId: 'righteous', size: 38, height: 8.5, x: 17.82, y: -16.19, rotation: -28.9 },
        { ...newItem('t3'), text: 'X Æ', fontId: 'playfairdisplay', size: 40, height: 6.9, start: 1.8, y: -40.03, backed: false },
      ],
      product: { ...newDesign().product, kind: 'stand', foot: { style: 'flat', depth: 60.2, thickness: 4, under: [] } },
    };
    let made = d;
    let kinds: string[] = [];
    for (let step = 0; step < 4; step++) {
      const { warnings } = await build(made);
      kinds = warnings.map((w) => w.kind);
      const loose = warnings.find((w) => w.kind === 'loose');
      if (!loose) break;
      made = applyFix(made, loose.fixes[0]!);
    }
    expect(kinds).not.toContain('loose');
    keepsWhole(await build(made));
  });

  it('go back to automatic when their name is retyped, but not when another one is', () => {
    const d = onFeet({ ...newDesign(), items: [{ ...newItem('t1'), text: 'Leen' }, { ...newItem('t2'), text: 'لين' }] }, [{ item: 't1', letter: 1 }]);
    expect(retype(d, 't1', 'Lea').product.foot.under).toEqual([]);
    expect(retype(d, 't2', 'لينا').product.foot.under).toEqual([{ item: 't1', letter: 1 }]);
  });
});

describe('where a name starts', () => {
  /** A deep letter with a name across it, on a 3 mm backing. The letter ends at 23 mm. */
  const across = (start: number, more: Partial<Design> = {}): Design => ({
    ...newDesign(),
    backing: { ...newDesign().backing, thickness: 3 },
    items: [
      { ...newItem('t1'), text: 'A', fontId: 'poppins', size: 110, height: 20, color: '#D9A441' },
      { ...newItem('t2'), text: 'Ahmed', fontId: 'poppins', size: 38, height: 10, start, y: -8 },
    ],
    ...more,
  });
  const nameOf = (r: BuildResult, d: Design) => r.parts.find((p) => p.color === d.items[1]!.color)!.mesh.positions;
  const range = (p: Float32Array): [number, number] => {
    const z = [...p].filter((_, i) => i % 3 === 2);
    return [Math.min(...z), Math.max(...z)];
  };

  it('is as far from the back as asked, on a backing of its own', async () => {
    for (const start of [12, 23]) {
      const d = across(start);
      const r = await build(d);
      keepsWhole(r);
      const [from, to] = range(nameOf(r, d));
      expect(from).toBeCloseTo(start + 3, 3);
      expect(to).toBeCloseTo(start + 13, 3);
      expect(r.levels.t2).toEqual({ bottom: start, top: start + 13 });
    }
  });

  it.each(['plain', 'keychain', 'stand'] as const)('keeps a %s one closed piece with every way to hold it together', async (kind) => {
    for (const hold of ['backing', 'bridges'] as const) {
      for (const show of [false, true]) {
        for (const style of kind === 'stand' ? (['plate', 'feet', 'flat'] as const) : (['plate'] as const)) {
          const d = across(9, { hold, outline: { ...newDesign().outline, show } });
          keepsWhole(await build(as(d, kind, { foot: { style, depth: 40 } })));
        }
      }
    }
  });

  it('counts from the text that lies furthest back, so nothing ever floats above the bed', async () => {
    const one = single('منصور');
    const r = await build({ ...one, items: one.items.map((i) => ({ ...i, start: 7 })) });
    keepsWhole(r);
    expect(r.size.z).toBeCloseTo((await build(one)).size.z);
    expect(r.overhang).toBe(false);
  });

  it('needs supports only when part of it begins in the air', async () => {
    expect((await build(across(0))).overhang).toBe(false);
    expect((await build(across(12))).overhang).toBe(true);
    const inside = across(20, { hold: 'none' });
    inside.items[0] = { ...inside.items[0]!, text: 'I', size: 300 };
    inside.items[1] = { ...inside.items[1]!, text: 'l', size: 20 };
    const r = await build(inside);
    keepsWhole(r);
    expect(r.overhang).toBe(false);
  });

  it('cannot be out of reach: it says so, and brings the name back', async () => {
    const d = across(30);
    const r = await build(d);
    expect(r.exportable).toBe(false);
    const w = r.warnings.find((x) => x.kind === 'loose')!;
    expect(w.fixes).toEqual([{ type: 'start', itemId: 't2', start: 23 }]);
    keepsWhole(await build(applyFix(d, w.fixes[0]!)));
    // Moved off the letter, it can only start at the back.
    const beside = across(12);
    beside.items[1] = { ...beside.items[1]!, x: 200 };
    expect((await build(beside)).warnings.find((x) => x.kind === 'loose')!.fixes).toEqual([{ type: 'start', itemId: 't2', start: 0 }]);
  });

  it('can lie right on top of a big letter, which stays easy to read', async () => {
    for (const [letter, name, font] of [['A', 'Ahmed', 'poppins'], ['و', 'وليد', 'cairo']] as const) {
      const d = across(23);
      d.items = [{ ...d.items[0]!, text: letter, fontId: font }, { ...d.items[1]!, text: name, fontId: font }];
      expect((await build(d)).warnings.map((w) => w.kind), name).toEqual([]);
      // Over a whole name the same would hide too much.
      d.items = [{ ...d.items[0]!, text: 'Noor', fontId: 'poppins', size: 60 }, d.items[1]!];
      expect((await build(d)).warnings.map((w) => w.kind), name).toContain('covered');
    }
  });

  it('counts what its backing hides', async () => {
    const hidden = async (start: number): Promise<number> => (await build(across(start, { backing: { ...newDesign().backing, thickness: 3, margin: 12 } }))).warnings.find((w) => w.kind === 'covered')?.count ?? 0;
    expect(await hidden(23)).toBeGreaterThan(await hidden(0));
  });

  it('stays when names are moved into a layout, and goes back to 0 with a new product', () => {
    const d = across(12);
    const moved = applyFix(d, { type: 'place', layout: 'row', placements: d.items.map((i) => ({ itemId: i.id, x: 1, y: 2, rotation: 0, height: 4 })) });
    expect(moved.items.map((i) => [i.start, i.height])).toEqual([[0, 20], [12, 10]]);
    expect(startProduct(d, 'keychain').design.items.every((i) => i.start === 0)).toBe(true);
  });
});

describe('a backing behind some names only', () => {
  /** A big letter with a name across it, and the backing behind the ones given. */
  const pairOf = (backed: [boolean, boolean], start = 0, more: Partial<Design> = {}): Design => ({
    ...newDesign(),
    backing: { ...newDesign().backing, thickness: 3 },
    items: [
      { ...newItem('t1'), text: 'F', fontId: 'poppins', size: 110, height: 5, color: '#D9A441', backed: backed[0] },
      { ...newItem('t2'), text: 'Faisal', fontId: 'poppins', size: 38, height: 7, start, y: -10, backed: backed[1] },
    ],
    ...more,
  });
  const colour = (r: BuildResult, color: string) => r.parts.find((p) => p.color === color)!.mesh.positions;
  const spread = (p: Float32Array, axis: number): [number, number] => {
    const on = [...p].filter((_, i) => i % 3 === axis);
    return [Math.min(...on), Math.max(...on)];
  };
  const [plate, gold, blue] = [newDesign().backing.color, '#D9A441', '#1F4E5F'];

  it('goes around the chosen name and leaves the other one bare', async () => {
    const both = await build(pairOf([true, true]));
    const letter = await build(pairOf([true, false]));
    const name = await build(pairOf([false, true]));
    [both, letter, name].forEach(keepsWhole);
    const wide = (r: BuildResult): number => spread(colour(r, plate), 0)[1] - spread(colour(r, plate), 0)[0];
    const letterWidth = spread(colour(both, gold), 0)[1] - spread(colour(both, gold), 0)[0];
    expect(wide(letter)).toBeLessThan(letterWidth + 8);
    expect(wide(name)).toBeCloseTo(wide(both), 0);
    // The bare one reaches the back by itself, and its front stays where it was.
    expect(spread(colour(letter, blue), 2)).toEqual([0, 10]);
    expect(spread(colour(both, blue), 2)).toEqual([3, 10]);
    expect(spread(colour(name, gold), 2)[0]).toBe(0);
  });

  it.each(['plain', 'keychain', 'stand'] as const)('keeps a %s one closed piece, wherever the bare name starts', async (kind) => {
    for (const backed of [[true, false], [false, true]] as [boolean, boolean][]) {
      for (const start of [0, 8]) {
        for (const show of [false, true]) {
          for (const style of kind === 'stand' ? (['plate', 'feet', 'flat'] as const) : (['plate'] as const)) {
            const d = pairOf(backed, start, { outline: { ...newDesign().outline, show } });
            keepsWhole(await build(as(d, kind, { foot: { style, depth: 50 } })));
          }
        }
      }
    }
  });

  it('joins the loose letters and dots of a bare Arabic name, also when nothing touches the backing', async () => {
    const d: Design = {
      ...newDesign(),
      items: [
        { ...newItem('t1'), text: 'أحلام', fontId: 'amiri', size: 60, backed: false },
        { ...newItem('t2'), text: 'Ahlam', fontId: 'poppins', size: 40, y: -70, color: gold },
      ],
    };
    const r = await build(d);
    keepsWhole(r);
    expect(r.warnings.map((w) => w.kind)).not.toContain('loose');
  });

  it('never gives a foot or a ring the colour of a letter', async () => {
    // Without them the letters end where they should.
    const lowest = async (d: Design): Promise<number> => spread(colour(await build(d), blue), 1)[0];
    for (const start of [0, 8]) {
      const d = pairOf([true, false], start);
      const plain = await lowest(as(d, 'plain'));
      for (const style of ['plate', 'feet'] as const) expect(await lowest(as(d, 'stand', { foot: { style, depth: 50 } })), style).toBeCloseTo(plain, 3);
      const bare = pairOf([false, true], start);
      const [, top] = spread(colour(await build(as(bare, 'keychain')), gold), 1);
      expect(top).toBeCloseTo(spread(colour(await build(as(bare, 'plain')), gold), 1)[1], 3);
    }
  });

  it('only bridges what does not already rest on the name behind it', async () => {
    const small = (backed: boolean): Design => {
      const d = pairOf([true, backed], 8);
      // Wide enough for every letter of the name to lie on it.
      return { ...d, items: [{ ...d.items[0]!, text: 'I', size: 700, y: 0 }, { ...d.items[1]!, text: 'il', size: 20, y: 0 }] };
    };
    const r = await build(small(false));
    keepsWhole(r);
    // Two letters and a dot, each on its own.
    const front = r.outlines.find((o) => o.id === 't2')!;
    const flat = areaOf(front.paths) * (3 + 7);
    const { positions, indices } = r.parts.find((p) => p.color === blue)!.mesh;
    const volume = new lib.Manifold(new lib.Mesh({ numProp: 3, vertProperties: positions, triVerts: indices })).volume();
    // Each bar would add 12 cubic mm or more.
    expect(Math.abs(volume - flat)).toBeLessThan(5);
  });

  it('stays behind the last name that is left', async () => {
    const d = pairOf([true, false]);
    const alone = { ...d, items: [d.items[1]!] };
    expect(backedBy(alone)).toEqual(new Set(['t2']));
    expect((await build(alone)).parts.map((p) => p.color)).toContain(plate);
    expect(backedBy({ ...d, items: [{ ...d.items[0]!, text: '  ' }, d.items[1]!] })).toEqual(new Set(['t2']));
    expect(backedBy({ ...d, hold: 'bridges' })).toEqual(new Set());
  });

  it('is kept when another product or layout is chosen', () => {
    const d = pairOf([true, false]);
    expect(startProduct(d, 'initial').design.items.map((i) => i.backed)).toEqual([true, false]);
    const moved = applyFix(d, { type: 'place', layout: 'row', placements: d.items.map((i) => ({ itemId: i.id, x: 1, y: 2, rotation: 0, height: 4 })) });
    expect(moved.items.map((i) => i.backed)).toEqual([true, false]);
  });

  it('rules out changing filament once by hand, because a bare name begins at the bed', async () => {
    const same = (backed: [boolean, boolean]): Design => {
      const d = pairOf(backed);
      return { ...d, items: d.items.map((i) => ({ ...i, color: blue })) };
    };
    const both = same([true, true]);
    expect(printSummary(both, await build(both)).changeAt).toBe(3);
    const one = same([true, false]);
    expect(printSummary(one, await build(one)).changeAt).toBeNull();
  });
});

describe('following a layout', () => {
  const start = (id: StartId, ...names: string[]): Design =>
    startProduct({ ...newDesign(), items: names.map((text, i) => ({ ...newItem(`t${i + 1}`), text })) }, id).design;
  const layouts = async (d: Design) => suggestLayouts((await build(d)).outlines);

  it('moves retyped names back into it, and then leaves them alone', async () => {
    const d = start('two-names', 'لين', 'Leen');
    const placed = follow(d, await layouts(d));
    expect(placed).not.toEqual(d);
    expect(follow(placed, await layouts(placed))).toBe(placed);
    expect(placed.items.map((i) => i.height)).toEqual(d.items.map((i) => i.height));

    const longer = retype(placed, placed.items[1]!.id, 'Abdulrahman');
    const again = follow(longer, await layouts(longer));
    expect(again.items.map((i) => i.x)).not.toEqual(longer.items.map((i) => i.x));
    expect((await build(again)).warnings.filter((w) => w.kind === 'covered')).toEqual([]);
  });

  it('leaves names that were moved by hand, and layouts that do not work for them', async () => {
    const d = start('two-names', 'لين', 'Leen');
    expect(follow({ ...d, arrange: null }, await layouts(d))).toEqual({ ...d, arrange: null });
    expect(follow(d, [])).toBe(d);
  });

  it('keeps the large initial in step with its name', () => {
    const d = start('initial', 'وليد');
    const letters = (x: Design): string[] => x.items.map((i) => i.text);
    const id = d.items[1]!.id;
    expect(letters(retype(d, id, 'أحلام'))).toEqual(['أ', 'أحلام']);
    expect(letters(retype(retype(d, id, ''), id, 'ahmed'))).toEqual(['A', 'ahmed']);
    // A letter that was chosen by hand stays.
    const other = retype(d, d.items[0]!.id, 'م');
    expect(letters(retype(other, id, 'أحلام'))).toEqual(['م', 'أحلام']);
  });
});

describe('product starts', () => {
  const starts: StartId[] = ['stand', 'two-names', 'initial', 'keychain', 'plain'];
  const texts = [['منصور'], ['Ahmed'], ['لين', 'Leen'], ['Leen', 'لين'], ['عبدالله', 'Abdullah']];

  it.each(starts)('%s keeps the texts and builds as one piece', async (id) => {
    for (const names of texts) {
      const d: Design = { ...newDesign(), items: names.map((text, i) => ({ ...newItem(`t${i + 1}`), text })) };
      const { design } = startProduct(d, id);
      expect(parseDesign(serializeDesign(design))).toEqual(design);
      const kept = design.items.map((i) => i.text);
      for (const n of names) expect(kept).toContain(n);
      const r = await build(design);
      expect(r.exportable, `${id} ${names.join(' ')}`).toBe(true);
      expect(r.warnings.filter((w) => w.kind === 'tips' || w.level === 'error')).toEqual([]);
    }
  });

  it.each(['stand', 'two-names', 'initial', 'keychain'] as const)('%s stays one closed piece in every combination of settings', async (id) => {
    const names = id === 'two-names' ? ['فيصل', 'Faisal'] : ['فيصل'];
    const { design } = startProduct({ ...newDesign(), items: names.map((text, i) => ({ ...newItem(`t${i + 1}`), text })) }, id);
    const placed = follow(design, suggestLayouts((await build(design)).outlines));
    for (const hold of ['backing', 'bridges'] as const) {
      for (const show of [false, true]) {
        for (const style of id === 'keychain' ? (['plate'] as const) : (['plate', 'feet', 'flat'] as const)) {
          const r = await build({ ...placed, hold, outline: { ...placed.outline, show }, product: { ...placed.product, foot: { ...placed.product.foot, style } } });
          keepsWhole(r);
          expect(r.parts.some((p) => p.color === placed.outline.color), `${hold} ${show} ${style}`).toBe(show);
        }
      }
    }
  });

  it('asks for the other language, with Arabic large behind and English in front', () => {
    const { design, typeInto } = startProduct({ ...newDesign(), items: [{ ...newItem('t1'), text: 'Leen' }] }, 'two-names');
    expect(design.items.map((i) => i.text)).toEqual(['', 'Leen']);
    expect(typeInto).toBe(design.items[0]!.id);
    expect(design.items[0]!.size).toBeGreaterThan(design.items[1]!.size);
    expect(design.items[1]!.height).toBeGreaterThan(design.items[0]!.height);
  });

  it('knows its own products again, and leaves nothing behind when switching between them', () => {
    const d: Design = { ...newDesign(), items: [{ ...newItem('t1'), text: 'وليد' }] };
    for (const id of starts) {
      const { design } = startProduct(d, id);
      expect(startOf(design)).toBe(id);
      for (const next of starts) {
        const switched = startProduct(design, next).design;
        expect(switched.items.map((i) => i.text), `${id} to ${next}`).toEqual(startProduct(d, next).design.items.map((i) => i.text));
        expect(startOf(switched)).toBe(next);
      }
    }
  });

  it('puts a name across its large first letter', () => {
    const { design } = startProduct({ ...newDesign(), items: [{ ...newItem('t1'), text: 'وليد' }] }, 'initial');
    expect(design.items.map((i) => i.text)).toEqual(['و', 'وليد']);
    expect(design.arrange).toBe('across');
  });
});

it('turns a shape the same way for every ring place', () => {
  const body = box(-20, -5, 40, 10);
  const top = addRing(transform(body, 0, 0, 90), { x: 0, y: 0 }, { place: 'top', hole: 5.5, wall: 3 });
  const right = addRing(body, { x: 0, y: 0 }, { place: 'right', hole: 5.5, wall: 3 });
  expect(right.centre.x).toBeCloseTo(top.centre.y, 3);
  expect(right.centre.y).toBeCloseTo(0, 3);
});
