import manifoldWasm from 'manifold-3d/manifold.wasm?url';
import { buildDesign, type BuildResult, type MeshData } from '../core/build.ts';
import type { Design } from '../core/design.ts';
import { toStl } from '../core/export/stl.ts';
import { printSummary } from '../core/export/summary.ts';
import { to3mf } from '../core/export/threemf.ts';
import { FontStore } from '../core/fonts/store.ts';
import { offset } from '../core/geom/poly.ts';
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

async function build(design: Design): Promise<BuildResult> {
  // An uploaded font can be megabytes long, and its id already says which one it is.
  const key = JSON.stringify({ ...design, fonts: design.fonts.map((f) => f.id) });
  if (last?.key !== key) {
    const manifold = await loadManifold(manifoldWasm).catch(() => {
      throw new NetworkError('manifold.wasm');
    });
    last = { key, result: await buildDesign(design, { store, manifold }) };
  }
  return last.result;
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
    summary: printSummary(design, result),
  };
}

export async function answer(request: Request): Promise<Response> {
  siteRoot = request.siteRoot;
  if (request.type === 'build') {
    return { id: request.id, ok: true, type: 'build', preview: await preview(request.design) };
  }
  const result = await build(request.design);
  if (!result.exportable || !result.solid) throw new Error('This design cannot be exported yet');
  const bytes = request.kind === 'stl' ? toStl(result.solid) : to3mf([{ name: request.title, parts: result.parts }], request.title);
  return { id: request.id, ok: true, type: 'file', bytes };
}
