import { beforeAll, describe, expect, it } from 'vitest';
import { buildDesign, type BuildResult, type MeshData } from '../core/build.ts';
import type { Design } from '../core/design.ts';
import { loadManifold, type ManifoldLib } from '../core/solid/manifold.ts';
import { allSamples } from './samples.ts';
import { store } from './helpers.ts';

let lib: ManifoldLib;
beforeAll(async () => {
  lib = await loadManifold();
});
const build = (d: Design): Promise<BuildResult> => buildDesign(d, { store, manifold: lib });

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
function solidOf(mesh: MeshData) {
  const m = new lib.Manifold(new lib.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices }));
  expect(m.status()).toBe('NoError');
  return m;
}
/** Each font gets its own test file, so the slow solid checks run side by side. */
export function fusedModelTests(fontId: string): void {
  describe(`fused models in ${fontId}`, () => {
  describe.each(['backing', 'bridges'] as const)('held by %s', (hold) => {
    it.each(allSamples(fontId))('%s is one closed solid whose colours fit together', async (_, design) => {
      const d = { ...design, hold, items: design.items.map((i) => ({ ...i, fallbackFontId: 'amiri' })) };
      const r = await build(d);
      expect(r.exportable).toBe(true);
      expect(openEdges(r.solid!)).toBe(0);
      const whole = solidOf(r.solid!);
      expect(whole.volume()).toBeGreaterThan(0);
      expect(whole.decompose()).toHaveLength(1);

      const parts = r.parts.map((p) => {
        expect(openEdges(p.mesh), p.name).toBe(0);
        return solidOf(p.mesh);
      });
      const total = parts.reduce((sum, p) => sum + p.volume(), 0);
      expect(total / whole.volume()).toBeCloseTo(1, 4);
      for (const [i, a] of parts.entries()) {
        for (const b of parts.slice(i + 1)) expect(a.intersect(b).volume()).toBeLessThan(1e-3);
      }
      // The bottom is flat on the bed.
      expect(whole.boundingBox().min[2]).toBeCloseTo(0, 5);
      expect(r.size.z).toBeCloseTo(whole.boundingBox().max[2], 3);
    });
  });
  });
}
