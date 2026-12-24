import lib3mf from '@3mfconsortium/lib3mf';
import { strFromU8, unzipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildDesign, type BuildResult } from '../core/build.ts';
import type { Design } from '../core/design.ts';
import { fileName } from '../core/export/names.ts';
import { toStl } from '../core/export/stl.ts';
import { printSummary } from '../core/export/summary.ts';
import { to3mf } from '../core/export/threemf.ts';
import { loadManifold, type ManifoldLib } from '../core/solid/manifold.ts';
import { allSamples, pair, single } from './samples.ts';
import { store } from './helpers.ts';

let lib: ManifoldLib;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let mf: any;
beforeAll(async () => {
  [lib, mf] = await Promise.all([loadManifold(), lib3mf()]);
});
const build = (d: Design) => buildDesign(d, { store, manifold: lib });
const export3mf = (r: BuildResult, name = 'منصور') => to3mf([{ name, parts: r.parts }], name);

/** Reads a file with the 3MF Consortium's own library, in strict mode. */
function check(bytes: Uint8Array) {
  mf.FS.writeFile('/in.3mf', bytes);
  const model = new mf.CWrapper().CreateModel();
  const reader = model.QueryReader('3mf');
  reader.SetStrictModeActive(true);
  reader.ReadFromFile('/in.3mf');
  expect(reader.GetWarningCount()).toBe(0);
  const all = (it: { MoveNext(): boolean }, get: string) => {
    const out: any[] = [];
    while (it.MoveNext()) out.push((it as any)[get]());
    return out;
  };
  return {
    unit: model.GetUnit(),
    build: all(model.GetBuildItems(), 'GetCurrent'),
    meshes: all(model.GetMeshObjects(), 'GetCurrentMeshObject'),
    components: all(model.GetComponentsObjects(), 'GetCurrentComponentsObject'),
    colorGroups: all(model.GetColorGroups(), 'GetCurrentColorGroup'),
  };
}
const attr = (xml: string, name: string) => [...xml.matchAll(new RegExp(` ${name}="([^"]*)"`, 'g'))].map((m) => m[1]);

describe('3MF', () => {
  it.each(allSamples())('%s is valid: one object, one closed part per colour', async (name, design) => {
    const r = await build(design);
    const file = check(export3mf(r, name));
    expect(file.build).toHaveLength(1);
    expect(file.components).toHaveLength(1);
    expect(file.meshes).toHaveLength(r.parts.length);
    file.meshes.forEach((m, i) => {
      expect(m.IsManifoldAndOriented()).toBe(true);
      expect(m.GetTriangleCount()).toBe(r.parts[i]!.mesh.indices.length / 3);
    });
  });

  it('stores millimetres and each part with its own colour and filament', async () => {
    const r = await build(pair());
    const files = unzipSync(export3mf(r));
    const model = strFromU8(files['3D/3dmodel.model']!);
    expect(model).toContain('unit="millimeter"');
    expect(attr(model, 'color')).toEqual(r.parts.map((p) => p.color + 'FF'));
    // Every part points at its own colour.
    expect(attr(model, 'pindex')).toEqual(['0', '1', '2']);
    const settings = strFromU8(files['Metadata/model_settings.config']!);
    expect(settings.match(/<part /g)).toHaveLength(3);
    expect(settings.match(/key="extruder" value="[123]"/g)!.length).toBeGreaterThanOrEqual(3);
    expect(model).not.toContain('BambuStudio');
  });

  it('gives a shared colour one filament across objects', async () => {
    const r = await build(single('أحلام'));
    const bytes = to3mf([{ name: 'a', parts: r.parts }, { name: 'b', parts: r.parts, x: 90 }], 'two');
    const file = check(bytes);
    expect(file.build).toHaveLength(2);
    expect(attr(strFromU8(unzipSync(bytes)['3D/3dmodel.model']!), 'color')).toHaveLength(2);
  });

  it('keeps awkward names intact', async () => {
    const r = await build(single('منصور'));
    const name = 'A&B <"منصور"> \u0001\u0007';
    const bytes = export3mf(r, name);
    expect(check(bytes).components[0].GetName()).toBe('A&B <"منصور"> ');
  });

  it('keeps several colours within reach of both nozzles, wherever the design sits', async () => {
    const place = async (d: Design) => {
      const r = await build(d);
      const model = strFromU8(unzipSync(export3mf(r))['3D/3dmodel.model']!);
      const t = attr(model, 'transform')[0]!.split(' ').map(Number);
      const xs = attr(model, 'x').map((x) => Number(x) + t[9]!);
      const ys = attr(model, 'y').map((y) => Number(y) + t[10]!);
      return { left: Math.min(...xs), right: Math.max(...xs), front: Math.min(...ys), back: Math.max(...ys) };
    };
    const wide = single('منصور', 'cairo', 76);
    const two = await place(wide);
    expect(two.right - two.left).toBeGreaterThan(215);
    expect(two.left).toBeGreaterThanOrEqual(20.5 - 1e-3);
    expect(two.right).toBeLessThanOrEqual(256 + 1e-3);
    // One colour needs only one nozzle, so it stays in the middle.
    const one = await place({ ...wide, hold: 'bridges' });
    expect(one.left).toBeCloseTo(256 - one.right, 2);
    const moved = single('منصور');
    const away = await place({ ...moved, items: [{ ...moved.items[0]!, x: 400, y: -300 }] });
    expect(away.left).toBeCloseTo(256 - away.right, 2);
    expect(away.front).toBeCloseTo(256 - away.back, 2);
  });

  it('places the model inside the bed', async () => {
    const r = await build(pair());
    const model = strFromU8(unzipSync(export3mf(r))['3D/3dmodel.model']!);
    const xs = attr(model, 'x').map(Number);
    const t = attr(model, 'transform')[0]!.split(' ').map(Number);
    expect(Math.min(...xs) + t[9]!).toBeGreaterThan(0);
    expect(Math.max(...xs) + t[9]!).toBeLessThan(256);
  });
});

describe('STL', () => {
  it.each(allSamples())('%s holds the whole solid', async (_, design) => {
    const r = await build(design);
    const stl = toStl(r.solid!);
    const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
    const count = view.getUint32(80, true);
    expect(count).toBe(r.solid!.indices.length / 3);
    expect(stl.byteLength).toBe(84 + 50 * count);
    let volume = 0;
    for (let t = 0; t < count; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((d) => view.getFloat32(84 + 50 * t + 12 + 12 * k + 4 * d, true)));
      volume += (a![0]! * (b![1]! * c![2]! - b![2]! * c![1]!) - a![1]! * (b![0]! * c![2]! - b![2]! * c![0]!) + a![2]! * (b![0]! * c![1]! - b![1]! * c![0]!)) / 6;
    }
    expect(volume / r.volume).toBeCloseTo(1, 3);
    // "solid" at the start would make some programs read it as a text file.
    expect(new TextDecoder().decode(stl.subarray(0, 5))).not.toBe('solid');
  });
});

describe('print summary', () => {
  it('matches the model', async () => {
    const d = pair();
    const r = await build(d);
    const s = printSummary(d, r);
    expect(s.size).toEqual(r.size);
    expect(s.volumeCm3).toBeCloseTo(r.volume / 1000, 6);
    expect(s.colors).toEqual(r.parts.map((p) => ({ color: p.color, name: p.name })));
    expect(s.settings).toMatchObject({ layerHeight: 0.2, nozzle: 0.4, supports: false });
  });

  it('says when a design is too wide for both nozzles', async () => {
    const wide = single('منصور', 'cairo', 82);
    expect(printSummary(wide, await build(wide)).checkNozzles).toBe(true);
    const bridged: Design = { ...wide, hold: 'bridges' };
    expect(printSummary(bridged, await build(bridged)).checkNozzles).toBe(false);
    expect(printSummary(pair(), await build(pair())).checkNozzles).toBe(false);
  });

  it('says when a single filament change is enough', async () => {
    const d = single('منصور');
    expect(printSummary(d, await build(d)).changeAt).toBeCloseTo(2.4);
    expect(printSummary(pair(), await build(pair())).changeAt).toBeNull();
    // The foot stands taller than the letters, so one swap by hand would colour half of it wrong.
    const stand = { ...d, product: { ...d.product, kind: 'stand' as const } };
    expect(printSummary(stand, await build(stand)).changeAt).toBeNull();
    const bridged: Design = { ...d, hold: 'bridges' };
    expect(printSummary(bridged, await build(bridged)).changeAt).toBeNull();
  });
});

describe('file names', () => {
  it('keeps Arabic and removes what file systems refuse', () => {
    expect(fileName('منصور + أحلام', '3mf')).toBe('منصور + أحلام.3mf');
    expect(fileName('a/b\\c:d*?"<>|\n', 'stl')).toBe('a b c d.stl');
    expect(fileName('  ', 'png')).toBe('name-maker.png');
    expect(fileName('..', 'png')).toBe('name-maker.png');
  });
});
