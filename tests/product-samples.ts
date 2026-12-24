import { beforeAll, describe, expect, it } from 'vitest';
import { buildDesign, type BuildResult, type MeshData } from '../core/build.ts';
import type { Design, Product } from '../core/design.ts';
import { loadManifold, type ManifoldLib } from '../core/solid/manifold.ts';
import { store } from './helpers.ts';
import { SAMPLE_TEXTS, single } from './samples.ts';
import { expectSound } from './solids.ts';

export const as = (d: Design, kind: Product['kind'], change: { ring?: Partial<Product['ring']>; foot?: Partial<Product['foot']> } = {}): Design => ({
  ...d,
  product: { kind, ring: { ...d.product.ring, ...change.ring }, foot: { ...d.product.foot, ...change.foot } },
});

/** Centre of mass and lowest point of a closed mesh, straight from its triangles. */
export function measure({ positions: p, indices }: MeshData): { x: number; y: number; z: number; minY: number } {
  let [v, x, y, z, minY] = [0, 0, 0, 0, Infinity];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((d) => p[3 * indices[i + k]! + d]!)) as [number[], number[], number[]];
    const t = (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6;
    v += t;
    x += (t * (a[0]! + b[0]! + c[0]!)) / 4;
    y += (t * (a[1]! + b[1]! + c[1]!)) / 4;
    z += (t * (a[2]! + b[2]! + c[2]!)) / 4;
    minY = Math.min(minY, a[1]!, b[1]!, c[1]!);
  }
  return { x: x / v, y: y / v, z: z / v, minY };
}

/** Every sample as a keychain and as a stand. Each font has its own test file, so they run side by side. */
export function productSampleTests(fontId: string): void {
  describe(`products in ${fontId}`, () => {
    let lib: ManifoldLib;
    beforeAll(async () => {
      lib = await loadManifold();
    });
    const build = (d: Design): Promise<BuildResult> => buildDesign(d, { store, manifold: lib });
    const keepsWhole = (r: BuildResult): void => expectSound(lib, r);

    it('makes level keychains of every sample', async () => {
      for (const [name, text] of Object.entries(SAMPLE_TEXTS)) {
        for (const place of ['top', 'left', 'right'] as const) {
          const r = await build(as(single(text, fontId, 24), 'keychain', { ring: { place } }));
          keepsWhole(r);
          const m = measure(r.solid!);
          const at = r.ring!;
          // Hanging from the hole, the way down is from the hole to the centre of mass.
          const [side, down] = place === 'top' ? [m.x - at.x, at.y - m.y] : [m.y - at.y, Math.abs(at.x - m.x)];
          expect(Math.abs((Math.atan2(side, down) * 180) / Math.PI), `${name} ${place}`).toBeLessThan(0.5);
        }
      }
    });

    it('stands every sample on a foot', async () => {
      for (const [name, text] of Object.entries(SAMPLE_TEXTS)) {
        const d = as(single(text, fontId, 40), 'stand');
        const r = await build(d);
        keepsWhole(r);
        const before = await build({ ...d, product: { ...d.product, kind: 'plain' } });
        expect(r.size.z, name).toBeCloseTo(d.product.foot.depth);
        expect(r.size.y, name).toBeCloseTo(before.size.y + d.product.foot.thickness - 0.5, 0);
      }
    });

    it('stands every sample on small feet', async () => {
      for (const text of Object.values(SAMPLE_TEXTS)) keepsWhole(await build(as(single(text, fontId, 40), 'stand', { foot: { style: 'feet', depth: 35 } })));
    });
  });
}
