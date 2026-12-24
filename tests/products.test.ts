import { beforeAll, describe, expect, it } from 'vitest';
import { PRINT } from '../config/print.ts';
import { buildDesign, type BuildResult } from '../core/build.ts';
import { newDesign, newItem, parseDesign, serializeDesign, type Design } from '../core/design.ts';
import { applyFix } from '../core/fixes.ts';
import { areaOf, boundsOf, intersect, transform, type Polygons } from '../core/geom/poly.ts';
import { follow } from '../core/layout/follow.ts';
import { suggestLayouts } from '../core/layout/suggest.ts';
import { addRing } from '../core/products/ring.ts';
import { lowerEdge, tipAngle } from '../core/products/stand.ts';
import { retype, startOf, startProduct, type StartId } from '../core/products/start.ts';
import { loadManifold, type ManifoldLib } from '../core/solid/manifold.ts';
import { massOf } from '../core/solid/mass.ts';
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

describe('centre of mass', () => {
  it('counts overlapping layers once', () => {
    const m = massOf([{ paths: box(0, 0, 10, 10), top: 2 }, { paths: box(0, 0, 5, 10), top: 4 }]);
    expect(m.volume).toBeCloseTo(300);
    expect(m.x).toBeCloseTo((200 * 5 + 100 * 2.5) / 300);
    expect(m.y).toBeCloseTo(5);
    expect(m.z).toBeCloseTo((200 * 1 + 100 * 3) / 300);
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

  it('warns when it would tip over, and the fix keeps it standing', async () => {
    const tall = as({ ...single('أ', 'cairo', 150), items: [{ ...newItem('a'), text: 'أحلام', size: 150, height: 2 }] }, 'stand', { foot: { depth: 8 } });
    const w = (await build(tall)).warnings.find((x) => x.kind === 'tips')!;
    expect(w.count).toBeLessThan(PRINT.limits.minTipAngle);
    const fixed = await build(applyFix(tall, w.fixes[0]!));
    expect(fixed.warnings.map((x) => x.kind)).not.toContain('tips');
    keepsWhole(fixed);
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
        for (const style of id === 'keychain' ? (['plate'] as const) : (['plate', 'flat'] as const)) {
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
