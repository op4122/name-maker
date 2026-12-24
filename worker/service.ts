import manifoldWasm from 'manifold-3d/manifold.wasm?url';
import { buildDesign, type BuildContext, type BuildResult, type MeshData } from '../core/build.ts';
import { fingerprint, type Design } from '../core/design.ts';
import { toStl } from '../core/export/stl.ts';
import { printSummary } from '../core/export/summary.ts';
import { to3mf } from '../core/export/threemf.ts';
import { simplifyPathsD } from 'clipper2-ts';
import { readUpload } from '../core/fonts/upload.ts';
import { FontStore } from '../core/fonts/store.ts';
import { boundsOf, offset } from '../core/geom/poly.ts';
import { suggestLayouts, type Layout, type LayoutItem } from '../core/layout/suggest.ts';
import { loadManifold } from '../core/solid/manifold.ts';
import { NetworkError, type Preview, type Request, type Response } from './protocol.ts';

let siteRoot = '';
const store = new FontStore(async (path) => {
  try {
    const res = await fetch(new URL(path, siteRoot));
    if (!res.ok) throw new Error(String(res.status));
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    throw new NetworkError(path);
  }
});

/** The last build is kept, so a download does not have to repeat it. */
let last: { key: string; result: BuildResult } | null = null;
const shapes: BuildContext['shapes'] = new Map();

async function build(design: Design): Promise<BuildResult> {
  const key = fingerprint(design);
  if (last?.key !== key) {
    const manifold = await loadManifold(manifoldWasm).catch(() => {
      throw new NetworkError('manifold.wasm');
    });
    last = { key, result: await buildDesign(design, { store, manifold, shapes }) };
  }
  return last.result;
}

/** Suggestions depend on the shapes of the names, not on where they are, so dragging reuses them. */
let suggested: { key: string; layouts: Layout[] } | null = null;
function layoutsFor(design: Design, outlines: LayoutItem[]): Layout[] {
  const key = JSON.stringify([outlines.find((o) => o.paths.length > 0)?.height, design.items.map(({ x: _x, y: _y, rotation: _r, color: _c, start: _s, height: _h, backed: _b, ...shape }) => shape)]);
  if (suggested?.key !== key) suggested = { key, layouts: suggestLayouts(outlines) };
  return suggested.layouts;
}

async function preview(design: Design): Promise<Preview> {
  const result = await build(design);
  const lib = await loadManifold();
  const spots = result.warnings.map((w): MeshData | null => {
    if (w.spots.length === 0) return null;
    // Slightly larger than the problem, so a hairline is still visible.
    const plate = lib.Manifold.extrude(offset(w.spots, 0.25).map((p) => p.map(({ x, y }): [number, number] => [x, y])), 0.3);
    const lifted = plate.translate(0, 0, w.z + 0.02);
    const mesh = lifted.getMesh();
    plate.delete();
    lifted.delete();
    return { positions: mesh.vertProperties, indices: mesh.triVerts };
  });
  return {
    parts: result.parts,
    warnings: result.warnings.map(({ spots: _, ...rest }) => rest),
    spots,
    exportable: result.exportable,
    items: result.outlines.map(({ id, paths }) => {
      const { x, y, rotation, size } = design.items.find((i) => i.id === id)!;
      return { id, paths: simplifyPathsD(paths, 0.15, true), box: boundsOf(paths)!, top: result.levels[id]!.top, x, y, rotation, size };
    }),
    layouts: layoutsFor(design, result.outlines),
    floor: result.foot?.floor ?? null,
    feet: result.feet,
    feetDepth: result.feetDepth,
    summary: printSummary(design, result),
  };
}

export async function answer(request: Request): Promise<Response> {
  siteRoot = request.siteRoot;
  if (request.type === 'build') {
    return { id: request.id, ok: true, type: 'build', preview: await preview(request.design) };
  }
  if (request.type === 'font') return { id: request.id, ok: true, type: 'font', font: readUpload(request.name, request.bytes) };
  const result = await build(request.design);
  if (!result.exportable || !result.solid) throw new Error('This design cannot be exported yet');
  const bytes = request.kind === 'stl' ? toStl(result.solid) : to3mf([{ name: request.title, parts: result.parts }], request.title, { supports: result.overhang });
  return { id: request.id, ok: true, type: 'file', bytes };
}
