import { PRINT } from '../config/print.ts';
import type { Design, TextItem } from './design.ts';
import type { Fix } from './fixes.ts';
import { suggestFallback } from './fonts/coverage.ts';
import type { FontStore } from './fonts/store.ts';
import { narrowGaps, thickenNeeded, thinSpots } from './geom/checks.ts';
import { areaOf, closeGaps, intersect, offset, regions, transform, union, type Polygons } from './geom/poly.ts';
import { covered, hidesTooMuch } from './layout/cover.ts';
import { suggestLayouts, type LayoutItem } from './layout/suggest.ts';
import { assemble, type Shape } from './products/assemble.ts';
import { fuse, type MeshData, type Part } from './solid/fused.ts';
import type { ManifoldLib } from './solid/manifold.ts';
import { isRtl } from './text/bidi.ts';
import { layoutItem } from './text/layout.ts';

export type { MeshData, Part };

export type WarningKind = 'missing' | 'loose' | 'thin' | 'gap' | 'same-height' | 'covered' | 'tips' | 'too-big';

export interface Warning {
  kind: WarningKind;
  /** An error blocks export. */
  level: 'error' | 'warn';
  itemId: string | null;
  /** How many loose pieces, thin strokes or gaps. For 'covered' the percentage hidden, for 'tips' the degrees it can lean. */
  count: number;
  /** The characters concerned, for 'missing'. */
  chars: string[];
  /** Where to point at the problem, and how high up. */
  spots: Polygons;
  z: number;
  fixes: Fix[];
}

export interface BuildResult {
  /** The outline of each item that has one, before it is moved or turned. */
  outlines: LayoutItem[];
  /** One part per colour. */
  parts: Part[];
  /** Everything merged. */
  solid: MeshData | null;
  size: { x: number; y: number; z: number };
  /** In cubic mm. */
  volume: number;
  warnings: Warning[];
  exportable: boolean;
  /** Middle of a keychain's hole. */
  ring: { x: number; y: number } | null;
  /** Where a stand's floor is, and where its foot ends and the design begins. */
  foot: { floor: number; top: number } | null;
}

export interface BuildContext {
  store: FontStore;
  manifold: ManifoldLib;
  /** What the last build found out about each item. Moving one, or typing in another, does not change it. */
  shapes?: Map<string, ItemShape>;
}

/** An item's outline around 0,0 and what is wrong with it. */
interface ItemShape {
  paths: Polygons;
  missing: string[];
  thin: Polygons;
  /** How much thicker it must be to have no thin strokes. */
  thickenBy: number | null;
  gaps: Polygons;
}

async function shapeOf(item: TextItem, store: FontStore): Promise<ItemShape> {
  const { minStroke, minGap } = PRINT.limits;
  const text = await layoutItem(item, store);
  let paths = offset(text.paths, item.thicken);
  if (item.fillGaps) paths = closeGaps(paths, minGap);
  const thin = thinSpots(paths, minStroke);
  return { paths, missing: text.missing, thin, thickenBy: thin.length > 0 ? thickenNeeded(paths, minStroke) : null, gaps: narrowGaps(paths, minGap) };
}

const NOTHING: BuildResult = {
  outlines: [],
  parts: [],
  solid: null,
  size: { x: 0, y: 0, z: 0 },
  volume: 0,
  warnings: [],
  exportable: false,
  ring: null,
  foot: null,
};

/** Turns a design into solids, and lists everything that could go wrong in the print. */
export async function buildDesign(design: Design, { store, manifold, shapes: known = new Map() }: BuildContext): Promise<BuildResult> {
  design.fonts.forEach((f) => store.add(f));
  const { minStep } = PRINT.limits;
  const warnings: Warning[] = [];
  const warn = (w: Pick<Warning, 'kind'> & Partial<Warning>): void => {
    warnings.push({ level: 'warn', itemId: null, count: 0, chars: [], spots: [], z: 0, fixes: [], ...w });
  };
  const base = design.hold === 'backing' ? design.backing.thickness : 0;

  const shapes: Shape[] = [];
  const outlines: LayoutItem[] = [];
  const used = new Set<string>();
  for (const item of design.items) {
    const { id: _id, x: _x, y: _y, rotation: _r, height: _h, color: _c, ...looks } = item;
    const key = JSON.stringify(looks);
    used.add(key);
    const shape = known.get(key) ?? (await shapeOf(item, store));
    known.set(key, shape);
    const { paths, missing, thin, thickenBy, gaps } = shape;
    if (missing.length > 0) warnMissing(item, missing, warn);
    if (paths.length === 0) continue;

    const z = base + item.height;
    const place = (p: Polygons): Polygons => transform(p, item.x, item.y, item.rotation);

    if (thin.length > 0) {
      const fixes: Fix[] = thickenBy ? [{ type: 'thicken', itemId: item.id, by: thickenBy }] : [];
      warn({ kind: 'thin', itemId: item.id, count: regions(thin).length, spots: place(thin), z, fixes });
    }
    if (gaps.length > 0) {
      const fixes: Fix[] = [{ type: 'fill-gaps', itemId: item.id }];
      warn({ kind: 'gap', itemId: item.id, count: regions(gaps).length, spots: place(gaps), z, fixes });
    }
    shapes.push({ item, paths: place(paths) });
    outlines.push({ id: item.id, paths, height: item.height, rtl: isRtl(item.text, item.direction) });
  }
  for (const key of known.keys()) if (!used.has(key)) known.delete(key);
  if (shapes.length === 0) return { ...NOTHING, warnings };

  // Lowest first: where items cross, the lower one keeps its body and the taller one rises from it.
  shapes.sort((a, b) => a.item.height - b.item.height);
  shapes.forEach((a, i) => {
    for (const b of shapes.slice(i + 1)) {
      if (b.item.height - a.item.height >= minStep - 1e-9) continue;
      const shared = intersect(a.paths, b.paths);
      if (areaOf(shared) < 0.5) continue;
      const highest = shapes.at(-1)!.item.height;
      warn({
        kind: 'same-height',
        itemId: b.item.id,
        count: 1,
        spots: shared,
        z: base + b.item.height,
        fixes: [{ type: 'raise', itemId: b.item.id, height: highest + Math.max(1, minStep) }],
      });
    }
  });

  const standing = shapes.map(({ item, paths }) => ({ paths, height: item.height }));
  for (const cover of covered(standing).filter((c) => hidesTooMuch(c))) {
    const best = suggestLayouts(outlines)[0];
    warn({
      kind: 'covered',
      itemId: shapes[cover.index]!.item.id,
      count: Math.round(100 * cover.share),
      spots: cover.spots,
      z: base + shapes.at(-1)!.item.height,
      fixes: best ? [{ type: 'place', layout: best.id, placements: best.placements }] : [],
    });
  }

  const footprint = union(shapes.flatMap((s) => s.paths));
  const { layers, ring, foot, tips } = assemble(design, shapes, footprint, base);
  if (tips) warn({ kind: 'tips', count: Math.round(tips.angle), fixes: tips.depth ? [{ type: 'foot', depth: tips.depth }] : [] });

  const fused = fuse(manifold, layers);
  if (fused.pieces !== 1) {
    const loose = regions(footprint).sort((a, b) => areaOf(b) - areaOf(a));
    warn({
      kind: 'loose',
      level: 'error',
      count: fused.pieces,
      spots: loose.slice(1).flat(),
      z: base + shapes.at(-1)!.item.height,
      fixes: (['backing', 'bridges'] as const).filter((h) => h !== design.hold).map((hold) => ({ type: 'hold', hold })),
    });
  }

  const { bed } = PRINT.printer;
  const fit = Math.min(bed.x / fused.size.x, bed.y / fused.size.y);
  if (fit < 1 || fused.size.z > bed.z) {
    // A little under, because letters and margins do not shrink in exactly the same steps.
    warn({ kind: 'too-big', count: 1, fixes: fit < 1 ? [{ type: 'scale', factor: fit * 0.98 }] : [] });
  }

  warnings.sort((a, b) => Number(b.level === 'error') - Number(a.level === 'error'));
  return {
    outlines,
    parts: fused.parts,
    solid: fused.solid,
    size: fused.size,
    volume: fused.volume,
    warnings,
    exportable: fused.pieces === 1,
    ring,
    foot,
  };
}

/** One warning for characters another font can draw, one for those that none can. */
function warnMissing(item: TextItem, chars: string[], warn: (w: Pick<Warning, 'kind'> & Partial<Warning>) => void): void {
  const codes = (s: string): number[] => [...s].map((c) => c.codePointAt(0)!);
  const findable = chars.filter((c) => suggestFallback(item.fontId, codes(c)) !== null);
  const lost = chars.filter((c) => !findable.includes(c));
  if (findable.length > 0) {
    const fontId = suggestFallback(item.fontId, findable.flatMap(codes));
    const fixes: Fix[] = fontId ? [{ type: 'fallback', itemId: item.id, fontId }] : [{ type: 'remove-chars', itemId: item.id, chars: findable }];
    warn({ kind: 'missing', itemId: item.id, count: findable.length, chars: findable, fixes });
  }
  if (lost.length > 0) {
    warn({ kind: 'missing', itemId: item.id, count: lost.length, chars: lost, fixes: [{ type: 'remove-chars', itemId: item.id, chars: lost }] });
  }
}
