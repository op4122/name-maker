import { PRINT } from '../config/print.ts';
import type { Design, TextItem } from './design.ts';
import type { Fix } from './fixes.ts';
import { suggestFallback } from './fonts/coverage.ts';
import type { FontStore } from './fonts/store.ts';
import { narrowGaps, thickenNeeded, thinSpots } from './geom/checks.ts';
import { areaOf, closeGaps, intersect, offset, regions, transform, union, type Polygons } from './geom/poly.ts';
import { covered, hidesTooMuch } from './layout/cover.ts';
import { suggestLayouts, type LayoutItem } from './layout/suggest.ts';
import { assemble, tiersOf, type FootSpot, type Shape } from './products/assemble.ts';
import { fuse, type MeshData, type Part } from './solid/fused.ts';
import type { ManifoldLib } from './solid/manifold.ts';
import { isRtl } from './text/bidi.ts';
import { layoutItem, type Letter } from './text/layout.ts';

export type { FootSpot, MeshData, Part };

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
  /** The letters of a design on small feet. */
  feet: FootSpot[] | null;
  /** For a stand that has no small feet yet: how deep they would have to be. */
  feetDepth: number | null;
  /** True if part of it begins in the air, so it needs supports. */
  overhang: boolean;
  /** Where each item begins and ends above the bed, by id. */
  levels: Record<string, { bottom: number; top: number }>;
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
  letters: Letter[];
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
  return { paths, letters: text.letters, missing: text.missing, thin, thickenBy: thin.length > 0 ? thickenNeeded(paths, minStroke) : null, gaps: narrowGaps(paths, minGap, item.size) };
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
  feet: null,
  feetDepth: null,
  overhang: false,
  levels: {},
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
  const drawn: { item: TextItem; shape: ItemShape }[] = [];
  for (const item of design.items) {
    const { id: _id, x: _x, y: _y, rotation: _r, start: _s, height: _h, color: _c, backed: _b, ...looks } = item;
    const key = JSON.stringify(looks);
    used.add(key);
    const shape = known.get(key) ?? (await shapeOf(item, store));
    known.set(key, shape);
    if (shape.missing.length > 0) warnMissing(item, shape.missing, warn);
    if (shape.paths.length > 0) drawn.push({ item, shape });
  }
  // What begins furthest back lies on the bed.
  const back = Math.min(...drawn.map((d) => d.item.start));
  for (const { item, shape } of drawn) {
    const { paths, letters, thin, thickenBy, gaps } = shape;
    const bottom = item.start - back;
    const z = bottom + base + item.height;
    const place = (p: Polygons): Polygons => transform(p, item.x, item.y, item.rotation);

    if (thin.length > 0) {
      const fixes: Fix[] = thickenBy ? [{ type: 'thicken', itemId: item.id, by: thickenBy }] : [];
      warn({ kind: 'thin', itemId: item.id, count: regions(thin).length, spots: place(thin), z, fixes });
    }
    if (gaps.length > 0) {
      const fixes: Fix[] = [{ type: 'fill-gaps', itemId: item.id }];
      warn({ kind: 'gap', itemId: item.id, count: regions(gaps).length, spots: place(gaps), z, fixes });
    }
    shapes.push({ item, paths: place(paths), letters: letters.map((l) => ({ text: l.text, paths: place(l.paths) })), bottom, top: z });
    outlines.push({ id: item.id, paths, height: item.height, rtl: isRtl(item.text, item.direction) });
  }
  for (const key of known.keys()) if (!used.has(key)) known.delete(key);
  if (shapes.length === 0) return { ...NOTHING, warnings };

  // Lowest first: where items cross, the lower one keeps its body and the taller one rises from it.
  shapes.sort((a, b) => a.top - b.top);
  const highest = shapes.at(-1)!.top;
  shapes.forEach((a, i) => {
    for (const b of shapes.slice(i + 1)) {
      if (b.top - a.top >= minStep - 1e-9) continue;
      const shared = intersect(a.paths, b.paths);
      if (areaOf(shared) < 0.5) continue;
      warn({
        kind: 'same-height',
        itemId: b.item.id,
        count: 1,
        spots: shared,
        z: b.top,
        fixes: [{ type: 'raise', itemId: b.item.id, height: b.item.height + highest - b.top + Math.max(1, minStep) }],
      });
    }
  });

  const tiers = tiersOf(design, shapes);
  const standing = shapes.map(({ paths, top, bottom, letters }) => {
    const { body, layers } = tiers.find((t) => t.bottom === bottom)!;
    return { paths, height: top, lone: letters.length === 1, ...(bottom > 0 && { plate: { paths: body, height: Math.min(...layers.map((l) => l.top)) } }) };
  });
  for (const cover of covered(standing).filter((c) => hidesTooMuch(c))) {
    const best = suggestLayouts(outlines)[0];
    warn({
      kind: 'covered',
      itemId: shapes[cover.index]!.item.id,
      count: Math.round(100 * cover.share),
      spots: cover.spots,
      z: highest,
      fixes: best ? [{ type: 'place', layout: best.id, placements: best.placements }] : [],
    });
  }

  const { layers, ring, foot, tips, feet, feetDepth, adrift, severed, overhang } = assemble(design, tiers);
  if (tips) warn({ kind: 'tips', count: Math.round(tips.angle), fixes: tips.fixes.map((f) => ({ type: 'foot', ...f })) });

  const fused = fuse(manifold, layers);
  if (fused.pieces !== 1) {
    const loose = regions(union(shapes.flatMap((s) => s.paths))).sort((a, b) => areaOf(b) - areaOf(a));
    // A text in the air first has to come back to what is behind it. Anything else is joined on its own level.
    const closer = adrift.flatMap((a) => a.shapes.map(({ item }): Fix => ({ type: 'start', itemId: item.id, start: back + a.start })));
    warn({
      kind: 'loose',
      level: 'error',
      itemId: closer.length > 0 ? adrift[0]!.shapes[0]!.item.id : null,
      count: fused.pieces,
      spots: adrift.length > 0 ? adrift.flatMap((a) => a.shapes.flatMap((s) => s.paths)) : loose.slice(1).flat(),
      z: highest,
      fixes: closer.length > 0 ? closer : severed ? severed.map((f) => ({ type: 'foot', ...f })) : (['backing', 'bridges'] as const).filter((h) => h !== design.hold).map((hold) => ({ type: 'hold', hold })),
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
    feet,
    feetDepth,
    overhang,
    levels: Object.fromEntries(shapes.map(({ item, bottom, top }) => [item.id, { bottom, top }])),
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
