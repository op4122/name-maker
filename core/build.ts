import { PRINT } from '../config/print.ts';
import type { Design, TextItem } from './design.ts';
import type { Fix } from './fixes.ts';
import { suggestFallback } from './fonts/coverage.ts';
import type { FontStore } from './fonts/store.ts';
import { narrowGaps, thickenNeeded, thinSpots } from './geom/checks.ts';
import { backing, bridge } from './geom/connect.ts';
import { areaOf, closeGaps, intersect, offset, regions, transform, union, type Polygons } from './geom/poly.ts';
import { covered, hidesTooMuch } from './layout/cover.ts';
import { suggestLayouts, type LayoutItem } from './layout/suggest.ts';
import { fuse, type Layer, type MeshData, type Part } from './solid/fused.ts';
import type { ManifoldLib } from './solid/manifold.ts';
import { isRtl } from './text/bidi.ts';
import { layoutItem } from './text/layout.ts';

export type { MeshData, Part };

export type WarningKind = 'missing' | 'loose' | 'thin' | 'gap' | 'same-height' | 'covered' | 'too-big';

export interface Warning {
  kind: WarningKind;
  /** An error blocks export. */
  level: 'error' | 'warn';
  itemId: string | null;
  /** How many loose pieces, thin strokes or gaps. For 'covered', the percentage hidden. */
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
}

export interface BuildContext {
  store: FontStore;
  manifold: ManifoldLib;
}

const NOTHING: BuildResult = {
  outlines: [],
  parts: [],
  solid: null,
  size: { x: 0, y: 0, z: 0 },
  volume: 0,
  warnings: [],
  exportable: false,
};

interface Shape {
  item: TextItem;
  paths: Polygons;
}

const label = (item: TextItem): string => item.text.replace(/\s+/g, ' ').trim().slice(0, 40);

/** Turns a design into solids, and lists everything that could go wrong in the print. */
export async function buildDesign(design: Design, { store, manifold }: BuildContext): Promise<BuildResult> {
  design.fonts.forEach((f) => store.add(f));
  const { minStroke, minGap, minStep } = PRINT.limits;
  const warnings: Warning[] = [];
  const warn = (w: Pick<Warning, 'kind'> & Partial<Warning>): void => {
    warnings.push({ level: 'warn', itemId: null, count: 0, chars: [], spots: [], z: 0, fixes: [], ...w });
  };
  const base = design.hold === 'backing' ? design.backing.thickness : 0;

  const shapes: Shape[] = [];
  const outlines: LayoutItem[] = [];
  for (const item of design.items) {
    const text = await layoutItem(item, store);
    if (text.missing.length > 0) warnMissing(item, text.missing, warn);
    if (text.paths.length === 0) continue;

    let paths = offset(text.paths, item.thicken);
    if (item.fillGaps) paths = closeGaps(paths, minGap);
    const z = base + item.height;
    const place = (p: Polygons): Polygons => transform(p, item.x, item.y, item.rotation);

    const thin = thinSpots(paths, minStroke);
    if (thin.length > 0) {
      const by = thickenNeeded(paths, minStroke);
      const fixes: Fix[] = by ? [{ type: 'thicken', itemId: item.id, by }] : [];
      warn({ kind: 'thin', itemId: item.id, count: regions(thin).length, spots: place(thin), z, fixes });
    }
    const gaps = narrowGaps(paths, minGap);
    if (gaps.length > 0) {
      const fixes: Fix[] = [{ type: 'fill-gaps', itemId: item.id }];
      warn({ kind: 'gap', itemId: item.id, count: regions(gaps).length, spots: place(gaps), z, fixes });
    }
    shapes.push({ item, paths: place(paths) });
    outlines.push({ id: item.id, paths, height: item.height, rtl: isRtl(item.text, item.direction) });
  }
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
      fixes: best ? [{ type: 'place', placements: best.placements }] : [],
    });
  }

  const footprint = union(shapes.flatMap((s) => s.paths));
  const layers: Layer[] = shapes.map(({ item, paths }) => ({
    name: label(item),
    color: item.color,
    paths,
    top: base + item.height,
  }));
  if (design.hold === 'backing') {
    layers.unshift({ name: 'Backing', color: design.backing.color, paths: backing(footprint, design.backing.margin), top: base });
  } else if (design.hold === 'bridges') {
    const top = shapes[0]!.item.height * design.bridge.heightRatio;
    const barsOf = new Map<Shape, Polygons>();
    for (const bar of bridge(footprint, design.bridge.width).bridges) {
      // A bridge takes the colour of the item it holds on to most.
      const owner =
        shapes.length === 1
          ? shapes[0]!
          : shapes
              .map((s) => ({ s, area: areaOf(intersect(bar, s.paths)) }))
              .reduce((best, next) => (next.area > best.area ? next : best)).s;
      barsOf.set(owner, [...(barsOf.get(owner) ?? []), ...bar]);
    }
    for (const [{ item }, bars] of barsOf) layers.push({ name: label(item), color: item.color, paths: union(bars), top });
  }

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
