import { beforeAll, describe, expect, it } from 'vitest';
import { PRINT } from '../config/print.ts';
import { buildDesign, type BuildContext, type BuildResult, type MeshData } from '../core/build.ts';
import { newDesign, newItem, type Design } from '../core/design.ts';
import { applyFix } from '../core/fixes.ts';
import { loadManifold, type ManifoldLib } from '../core/solid/manifold.ts';
import { pair, single } from './samples.ts';
import { store } from './helpers.ts';

let lib: ManifoldLib;
beforeAll(async () => {
  lib = await loadManifold();
});
const build = (d: Design): Promise<BuildResult> => buildDesign(d, { store, manifold: lib });

/** Read back through Manifold, which refuses anything that is not a proper solid. */
function solidOf(mesh: MeshData) {
  const m = new lib.Manifold(new lib.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices }));
  expect(m.status()).toBe('NoError');
  return m;
}
const heightAt = (m: MeshData): number => Math.max(...m.positions.filter((_, i) => i % 3 === 2));

describe('fused model rules', () => {
  it('gives each colour one part, and merges items that share a colour', async () => {
    const d = pair();
    expect((await build(d)).parts.map((p) => p.color).sort()).toEqual(['#1F4E5F', '#D9A441', '#F4EFE6']);
    const same = { ...d, items: d.items.map((i) => ({ ...i, color: '#112233' })) };
    expect((await build(same)).parts.map((p) => p.color).sort()).toEqual(['#112233', '#F4EFE6']);
  });

  it('keeps the top of both names where they cross', async () => {
    const r = await build(pair());
    const top = (color: string) => heightAt(r.parts.find((p) => p.color === color)!.mesh);
    expect(top('#1F4E5F')).toBeCloseTo(2.4 + 4, 3);
    expect(top('#D9A441')).toBeCloseTo(2.4 + 5.2, 3);
    expect(r.warnings.filter((w) => w.kind === 'same-height')).toEqual([]);
  });

  it('warns when crossing names have the same height, and raises one', async () => {
    const d = pair();
    d.items[1]!.height = 4;
    const w = (await build(d)).warnings.find((x) => x.kind === 'same-height')!;
    const fixed = applyFix(d, w.fixes[0]!);
    expect(Math.abs(fixed.items[0]!.height - fixed.items[1]!.height)).toBeGreaterThanOrEqual(PRINT.limits.minStep);
    expect((await build(fixed)).warnings.filter((x) => x.kind === 'same-height')).toEqual([]);
  });

  it('refuses to export loose parts until one of its fixes is applied', async () => {
    const d: Design = { ...single('منصور'), hold: 'none' };
    const r = await build(d);
    expect(r.exportable).toBe(false);
    const loose = r.warnings.find((w) => w.kind === 'loose')!;
    expect(loose.level).toBe('error');
    expect(loose.count).toBe(3);
    expect(loose.spots.length).toBeGreaterThan(0);
    expect(loose.fixes.length).toBe(2);
    for (const fix of loose.fixes) {
      const fixed = await build(applyFix(d, fix));
      expect(fixed.exportable).toBe(true);
      expect(solidOf(fixed.solid!).decompose()).toHaveLength(1);
    }
    expect(d.hold).toBe('none');
  });

  it('needs no backing for a word that is already one piece', async () => {
    const r = await build({ ...single('Ahmed', 'pacifico'), hold: 'none' });
    expect(r.exportable).toBe(true);
    expect(r.parts).toHaveLength(1);
  });

  it('offers thickening that really removes the thin-stroke warning', async () => {
    const d = single('Ahmed', 'greatvibes', 30);
    const w = (await build(d)).warnings.find((x) => x.kind === 'thin')!;
    const fixed = applyFix(d, w.fixes[0]!);
    expect(fixed.items[0]!.thicken).toBeGreaterThan(0);
    expect((await build(fixed)).warnings.filter((x) => x.kind === 'thin')).toEqual([]);
  });

  it('offers a font for missing characters, and removal when no font has them', async () => {
    const d = single('Ahmed أحمد 🙂', 'pacifico');
    const missing = (await build(d)).warnings.filter((w) => w.kind === 'missing');
    expect(missing.flatMap((w) => w.chars)).toEqual(['أ', 'ح', 'م', 'د', '🙂']);
    let fixed = d;
    for (const w of missing) fixed = applyFix(fixed, w.fixes[0]!);
    const r = await build(fixed);
    expect(r.warnings.filter((w) => w.kind === 'missing')).toEqual([]);
    expect(fixed.items[0]!.text).toBe('Ahmed أحمد ');
  });

  it('warns when the model is larger than the bed, and scales it to fit', async () => {
    const d = single('السعادة رحلة جميلة', 'cairo', 90);
    const w = (await build(d)).warnings.find((x) => x.kind === 'too-big')!;
    const r = await build(applyFix(d, w.fixes[0]!));
    expect(r.size.x).toBeLessThanOrEqual(PRINT.printer.bed.x);
    expect(r.size.x).toBeGreaterThan(PRINT.printer.bed.x * 0.9);
  });

  it.each(['', '  \n '])('has nothing to export for empty text %j', async (text) => {
    for (const d of [single(text), newDesign()]) {
      const r = await build(d);
      expect(r).toMatchObject({ parts: [], solid: null, exportable: false, warnings: [], volume: 0 });
    }
  });

  it('ignores an empty item beside a real one', async () => {
    const d = single('منصور');
    d.items.push({ ...newItem('b'), text: ' ' });
    expect((await build(d)).exportable).toBe(true);
  });

  it('gives the same model when it remembers the shapes of the last build', async () => {
    const shapes: BuildContext['shapes'] = new Map();
    const next = (d: Design): Promise<BuildResult> => buildDesign(d, { store, manifold: lib, shapes });
    const first = pair();
    await next(first);
    expect(shapes.size).toBe(2);
    const [a, b] = first.items as [Design['items'][0], Design['items'][0]];
    // Moved, turned, recoloured and raised: the remembered shape still counts.
    const moved = { ...first, items: [a, { ...b, x: b.x + 7, rotation: 20, color: '#C62F3B', height: b.height + 1 }] };
    const kept = [...shapes.values()];
    expect(await next(moved)).toEqual(await build(moved));
    expect([...shapes.values()]).toEqual(kept);
    // Anything that changes the letters does not use it.
    for (const change of [{ text: 'Leen' }, { size: 30 }, { fontId: 'rakkas' }, { thicken: 0.4 }, { fillGaps: true }, { letterSpacing: 3 }]) {
      const d = { ...first, items: [a, { ...b, ...change }] };
      expect(await next(d)).toEqual(await build(d));
      expect(shapes.size).toBe(2);
    }
  });

  it('gives the same model every time', async () => {
    const [a, b] = [await build(pair()), await build(pair())];
    expect(a.solid).toEqual(b.solid);
  });
});
