import { expect } from 'vitest';
import type { BuildResult, MeshData } from '../core/build.ts';
import type { ManifoldLib } from '../core/solid/manifold.ts';

/** Closed means: every edge is used by exactly two triangles, once in each direction. */
function openEdges({ indices }: MeshData): number {
  const seen = new Map<string, number>();
  for (let t = 0; t < indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = indices[t + k]!;
      const b = indices[t + ((k + 1) % 3)]!;
      seen.set(`${a}_${b}`, (seen.get(`${a}_${b}`) ?? 0) + 1);
    }
  }
  let bad = 0;
  for (const [edge, count] of seen) {
    const [a, b] = edge.split('_');
    if (count !== 1 || seen.get(`${b}_${a}`) !== 1) bad++;
  }
  return bad;
}
/** Read back through Manifold, which refuses anything that is not a proper solid. */
function solidOf(lib: ManifoldLib, mesh: MeshData) {
  const m = new lib.Manifold(new lib.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices }));
  expect(m.status()).toBe('NoError');
  return m;
}
/** One closed piece, flat on the bed, whose colour parts fill it exactly without sharing space. */
export function expectSound(lib: ManifoldLib, r: BuildResult): void {
  expect(r.exportable).toBe(true);
  expect(openEdges(r.solid!)).toBe(0);
  const whole = solidOf(lib, r.solid!);
  expect(whole.volume()).toBeGreaterThan(0);
  expect(whole.decompose()).toHaveLength(1);

  const parts = r.parts.map((p) => {
    expect(openEdges(p.mesh), p.name).toBe(0);
    return solidOf(lib, p.mesh);
  });
  const total = parts.reduce((sum, p) => sum + p.volume(), 0);
  expect(total / whole.volume()).toBeCloseTo(1, 4);
  for (const [i, a] of parts.entries()) {
    for (const b of parts.slice(i + 1)) expect(a.intersect(b).volume()).toBeLessThan(1e-3);
  }
  // The bottom is flat on the bed.
  expect(whole.boundingBox().min[2]).toBeCloseTo(0, 5);
  expect(r.size.z).toBeCloseTo(whole.boundingBox().max[2], 3);
}
