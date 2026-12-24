import { beforeAll, describe, it } from 'vitest';
import { buildDesign, type BuildResult } from '../core/build.ts';
import type { Design } from '../core/design.ts';
import { loadManifold, type ManifoldLib } from '../core/solid/manifold.ts';
import { allSamples } from './samples.ts';
import { store } from './helpers.ts';
import { expectSound } from './solids.ts';

let lib: ManifoldLib;
beforeAll(async () => {
  lib = await loadManifold();
});
const build = (d: Design): Promise<BuildResult> => buildDesign(d, { store, manifold: lib });

/** Each font gets its own test file, so the slow solid checks run side by side. */
export function fusedModelTests(fontId: string): void {
  describe(`fused models in ${fontId}`, () => {
  describe.each(['backing', 'bridges'] as const)('held by %s', (hold) => {
    it.each(allSamples(fontId))('%s is one closed solid whose colours fit together', async (_, design) => {
      const d = { ...design, hold, items: design.items.map((i) => ({ ...i, fallbackFontId: 'amiri' })) };
      const r = await build(d);
      expectSound(lib, r);
    });
  });
  });
}
