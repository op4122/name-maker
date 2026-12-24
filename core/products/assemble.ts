import { PRINT } from '../../config/print.ts';
import { backedBy, RANGE, type Design, type FootStyle, type LetterRef, type TextItem } from '../design.ts';
import { backing, bridge } from '../geom/connect.ts';
import { areaOf, boundsOf, intersect, offset, subtract, union, type Polygons } from '../geom/poly.ts';
import type { Layer } from '../solid/fused.ts';
import { massOf } from '../solid/mass.ts';
import { piecesOf } from '../solid/pieces.ts';
import { chooseRests, NEAR, restingPlaces, type Rest } from './feet.ts';
import { addRing } from './ring.ts';
import { feetDepth } from './start.ts';
import { box, contact, lowerEdge, tipAngle, type FloorPoint } from './stand.ts';

export interface Shape {
  item: TextItem;
  paths: Polygons;
  /** In reading order. */
  letters: { text: string; paths: Polygons }[];
  /** Where the letters begin and end above the bed, with the backing they stand on. */
  bottom: number;
  top: number;
}

/** Texts that begin at the same distance from the back. They share a backing, a rim and bridges. */
export interface Tier {
  bottom: number;
  shapes: Shape[];
  layers: Layer[];
  /** The outline of all of it. */
  body: Polygons;
  /** The layer that carries a ring or meets a foot. */
  carrier: Layer;
  /** True if that layer is a backing. */
  plated: boolean;
}

/** A letter that could have a foot, and whether it has one. */
export interface FootSpot extends LetterRef {
  text: string;
  on: boolean;
  /** False if something else is under it. */
  free: boolean;
}

export interface Tips {
  /** How far it can lean before it falls. */
  angle: number;
  /** What would keep it standing. A foot with `choose` lets the app pick the letters again. */
  fixes: { style: FootStyle; depth: number; choose?: boolean }[];
}

export interface Assembly {
  /** In the order that parts keep shared space. */
  layers: Layer[];
  ring: { x: number; y: number } | null;
  foot: { floor: number; top: number } | null;
  /** Set when a stand may fall over. */
  tips: Tips | null;
  /** Null unless it stands on small feet. */
  feet: FootSpot[] | null;
  /** For a stand that has no small feet yet: how deep they would have to be. */
  feetDepth: number | null;
  /** Texts that touch nothing behind them, and where they would have to begin to do so. */
  adrift: { shapes: Shape[]; start: number }[];
  /** Set when cutting the lower edge flat takes a letter apart: what to stand it on instead. */
  severed: Tips['fixes'] | null;
  /** True if something begins in the air, so it can only be printed on supports. */
  overhang: boolean;
}

export const label = (item: TextItem): string => item.text.replace(/\s+/g, ' ').trim().slice(0, 40);

/** Letters, outline, and backing or bridges, for each distance that texts begin at. `shapes` run from low to high. */
export function tiersOf(design: Design, shapes: Shape[]): Tier[] {
  const tiers: Tier[] = [];
  for (const bottom of [...new Set(shapes.map((s) => s.bottom))].sort((a, b) => a - b)) {
    const behind = tiers.flatMap((t) => t.layers).filter((l) => l.top >= bottom - 1e-6);
    tiers.push(tier(design, bottom, shapes.filter((s) => s.bottom === bottom), union(behind.flatMap((l) => l.paths))));
  }
  return tiers;
}

/** Everything together, with what the product adds. */
export function assemble(design: Design, tiers: Tier[]): Assembly {
  const made = finished(design, tiers);
  const layers = made.layers.filter((l) => l.paths.length > 0);
  return { ...made, layers, adrift: adriftOf(tiers), overhang: hangs(layers) };
}

/** `rest` is what these texts can rest on. */
function tier(design: Design, bottom: number, shapes: Shape[], rest: Polygons): Tier {
  const { outline } = design;
  const base = design.hold === 'backing' ? design.backing.thickness : 0;
  const lowest = shapes[0]!.item;
  const layers: Layer[] = shapes.map(({ item, paths, top }) => ({ name: label(item), color: item.color, paths, bottom, top }));

  const rimmed = (of: Shape[]): Polygons => {
    const letters = union(of.flatMap((s) => s.paths));
    return outline.show ? offset(letters, outline.margin) : letters;
  };
  let body = rimmed(shapes);
  if (outline.show) {
    // The rim stays under the letters, however low they are set.
    const height = Math.max(0.2, Math.min(outline.height, lowest.height - PRINT.limits.minStep));
    layers.unshift({ name: 'Outline', color: outline.color, paths: body, bottom, top: bottom + base + height });
  }
  const backed = backedBy(design);
  const chosen = shapes.filter((s) => backed.has(s.item.id));
  let carrier: Layer;
  if (design.hold === 'backing') {
    // Also where no text here has a backing, so that a foot or a ring never looks like part of a letter.
    carrier = { name: 'Backing', color: design.backing.color, paths: [], bottom, top: bottom + base };
  } else {
    // It continues what lies outermost: the rim if there is one, else the lowest letters.
    carrier = outline.show ? { ...layers[0]!, paths: [] } : { name: label(lowest), color: lowest.color, paths: [], bottom, top: shapes[0]!.top };
  }
  if (chosen.length > 0) {
    carrier.paths = backing(rimmed(chosen), design.backing.margin);
    body = chosen.length === shapes.length ? carrier.paths : union(body, carrier.paths);
  }
  if (design.hold !== 'none' && chosen.length < shapes.length) {
    const bars = bridges(design, shapes, body, bottom, rest);
    layers.push(...bars);
    body = union(body, bars.flatMap((b) => b.paths));
  }
  const plated = chosen.length > 0;
  // Where two layers cross, the first one keeps the shared space.
  return { bottom, shapes, layers: plated ? [carrier, ...layers] : [...layers, carrier], body, carrier, plated };
}

function finished(design: Design, tiers: Tier[]): Omit<Assembly, 'adrift' | 'overhang'> {
  const layers = tiers.flatMap((t) => t.layers);
  const none = { ring: null, foot: null, tips: null, feet: null, feetDepth: null, severed: null };
  switch (design.product.kind) {
    case 'plain':
      return { ...none, layers };
    case 'keychain': {
      // The ring lies on the bed, so it holds on to what begins there.
      const { body, carrier } = tiers[0]!;
      const { paths, centre } = addRing(body, massOf(layers), design.product.ring);
      carrier.paths = union(carrier.paths, paths);
      return { ...none, layers, ring: centre };
    }
    case 'stand': {
      const { foot } = design.product;
      if (foot.style === 'feet') return { ...none, ...stand(design, tiers, layers, 'feet') };
      // Tried first, because a foot adds to the layer that carries it.
      const [small] = trying(design, tiers, 'feet', feetDepth(design)).filter((f) => f.style === 'feet');
      return { ...none, ...stand(design, tiers, layers, foot.style), feetDepth: small?.depth ?? feetDepth(design) };
    }
  }
}

/** A letter holds on to what is behind it if at least this part of it touches. */
const RESTS = 0.25;

/** Bars between loose pieces, each in the colour of the item it holds on to most. Pieces that rest on `rest` are not loose. */
function bridges(design: Design, shapes: Shape[], paths: Polygons, bottom: number, rest: Polygons): Layer[] {
  // Next to a backing they are at least as strong as it is.
  const base = design.hold === 'backing' ? design.backing.thickness : 0;
  const top = bottom + Math.max(base, shapes[0]!.item.height * design.bridge.heightRatio);
  const held = (piece: Polygons): boolean => areaOf(intersect(piece, rest)) > RESTS * areaOf(piece);
  const barsOf = new Map<Shape, Polygons>();
  for (const bar of bridge(paths, design.bridge.width, held).bridges) {
    const owner =
      shapes.length === 1
        ? shapes[0]!
        : shapes
            .map((s) => ({ s, area: areaOf(intersect(bar, s.paths)) }))
            .reduce((best, next) => (next.area > best.area ? next : best)).s;
    barsOf.set(owner, [...(barsOf.get(owner) ?? []), ...bar]);
  }
  return [...barsOf].map(([{ item }, bars]) => ({ name: label(item), color: item.color, paths: union(bars), bottom, top }));
}

/** Tiers that no earlier tier reaches. */
function adriftOf(tiers: Tier[]): Assembly['adrift'] {
  return tiers.flatMap(({ bottom, body, shapes }, i) => {
    if (i === 0) return [];
    const behind = tiers.slice(0, i).flatMap((t) => t.layers).filter((l) => areaOf(intersect(l.paths, body)) > 0.5);
    const reach = Math.max(0, ...behind.map((l) => l.top));
    return reach >= bottom - 1e-6 ? [] : [{ shapes, start: reach }];
  });
}

/** True if any layer begins in front of the bed with nothing right behind part of it. */
function hangs(layers: Layer[]): boolean {
  const bottoms = [...new Set(layers.map((l) => l.bottom ?? 0))].filter((b) => b > 0);
  return bottoms.some((b) => {
    const begins = union(layers.filter((l) => l.bottom === b).flatMap((l) => l.paths));
    const behind = union(layers.filter((l) => (l.bottom ?? 0) < b && l.top >= b - 0.01).flatMap((l) => l.paths));
    // An edge this narrow holds itself up.
    return offset(subtract(begins, behind), -0.4).length > 0;
  });
}

/** How much a flat edge cuts off. A shallower cut is for thin strokes, which a deeper one would cut through. */
const TRIMS = [1, 0.6, 0.3];
/** How far a foot reaches into the body, so that they print as one. */
const SINK = 0.5;
/** Degrees more than the limit to keep free to the left and right. */
const SIDEWAYS_SPARE = 4;
/** The narrowest foot, and the narrowest space worth leaving between two. */
const PAD = 8;
const APART = 5;
/** The narrowest leg down to it. One longer than `short` shows, so it stays between `long` and `max` wide. */
const LEG = { min: 3, max: 8, short: 3, long: 5 };

type Standing = Pick<Assembly, 'layers' | 'foot' | 'tips' | 'feet' | 'severed'>;

/** What it would take to stand this way: the depth that was asked for if that holds, else what does. */
function trying(design: Design, tiers: Tier[], style: FootStyle, depth: number): Tips['fixes'] {
  // On copies, because a foot adds to the layer that carries it.
  const copies = tiers.map((t) => {
    const carrier = { ...t.carrier };
    return { ...t, carrier, layers: t.layers.map((l) => (l === t.carrier ? carrier : l)) };
  });
  const { product } = design;
  const change = { ...design, product: { ...product, foot: { ...product.foot, depth } } };
  const { tips } = stand(change, copies, copies.flatMap((t) => t.layers), style, false);
  return tips === null ? [{ style, depth }] : tips.fixes;
}

/** `asked` is false while looking for something better to offer. */
function stand(design: Design, tiers: Tier[], layers: Layer[], style: FootStyle, asked = true): Standing {
  const { depth, thickness } = design.product.foot;
  const body = tiers.flatMap((t) => t.body);
  const { minX, maxX, minY, maxY } = boundsOf(body)!;
  const limit = PRINT.limits.minTipAngle;
  const letters = boundsOf(tiers.flatMap((t) => t.shapes.flatMap((s) => s.paths)))!;
  const leans = (standsOn: FloorPoint[], all: Layer[], floor: number): number => {
    const mass = massOf(all);
    return tipAngle(standsOn, mass, mass.y - floor);
  };
  /** The first depth that keeps it standing. */
  const enough = (angleAt: (d: number) => number): number | null => {
    for (let d = Math.ceil((depth + 1) / 5) * 5; d <= RANGE.footDepth[1]; d += 5) if (angleAt(d) >= limit + 0.5) return d;
    return null;
  };
  /** Ways of standing that work better than the one asked for. */
  const others = (styles: FootStyle[], change = design): Tips['fixes'] =>
    styles.flatMap((s) => trying(change, tiers, s, s === 'feet' && style === 'flat' ? feetDepth(design) : depth));

  if (style === 'flat') {
    // Cut high enough for the letters to reach the floor. A backing alone is far too thin to stand on.
    const cutAt = (floor: number): Layer[] => {
      const above = box(minX - 1, floor, maxX + 1, maxY + 1);
      return layers.map((l) => ({ ...l, paths: intersect(l.paths, above) })).filter((l) => l.paths.length > 0);
    };
    const before = piecesOf(layers);
    const trim = TRIMS.find((t) => piecesOf(cutAt(letters.minY + t)) <= before);
    const floor = letters.minY + (trim ?? TRIMS[0]!);
    const cut = cutAt(floor);
    const angle = leans(contact(cut, floor), cut, floor);
    const instead = angle < limit || trim === undefined ? others(['feet', 'plate']) : [];
    return { layers: cut, foot: { floor, top: floor }, feet: null, tips: angle < limit ? { angle, fixes: instead } : null, severed: trim === undefined && before === 1 ? instead : null };
  }

  const middle = massOf(layers);
  if (style === 'feet') {
    const floor = Math.min(letters.minY + SINK - thickness, minY);
    const placed = tiers.flatMap((t) => t.shapes.flatMap((s) => s.letters.map((l, letter) => ({ shape: s, text: l.text, item: s.item.id, letter, paths: l.paths, thicken: s.item.thicken }))));
    // Backings are not in the way: a foot goes past them to the letter itself.
    const solid = union(tiers.flatMap((t) => t.layers.filter((l) => l !== t.carrier || !t.plated).flatMap((l) => l.paths)));
    const rests = restingPlaces(placed, solid);
    const is = (a: LetterRef) => (b: LetterRef): boolean => a.item === b.item && a.letter === b.letter;
    const wanted = rests.filter((r) => design.product.foot.under.some(is(r)));
    const needed = (middle.y - floor) * Math.tan(((limit + SIDEWAYS_SPARE) * Math.PI) / 180);
    const chosen = wanted.length > 0 ? wanted : chooseRests(rests, middle, needed, maxX - minX);
    if (chosen.length > 0) {
      const top = floor + thickness;
      const pads = chosen.map(padsOf);
      const made = (d: number): Layer[] => [
        ...layers,
        ...chosen.flatMap((r, i): Layer[] => {
          const { shape } = placed.find(is(r))!;
          // In the colour of the backing, so that no letter seems to have grown a tail.
          const { name, color } = tiers.find((t) => t.bottom === shape.bottom)!.carrier;
          const part = { name, color };
          return [
            { ...part, paths: pads[i]!.flatMap(({ from, to }) => box(from, floor, to, top)), top: Math.max(d, shape.bottom + 1) },
            { ...part, paths: legs(r, floor, top), top: shape.top },
          ];
        }),
      ];
      const angleAt = (d: number): number => leans(pads.flat().flatMap(({ from, to }) => corners(from, to, d)), made(d), floor);
      const angle = angleAt(depth);
      const spots = placed.map((l) => ({ item: l.item, letter: l.letter, text: l.text, on: chosen.some(is(l)), free: rests.some(is(l)) }));
      let tips: Tips | null = null;
      if (angle < limit) {
        const deeper = enough(angleAt);
        tips = { angle, fixes: deeper === null ? [] : [{ style, depth: deeper }] };
        // Letters chosen by hand can all be on one side. Then no depth helps.
        if (wanted.length > 0) {
          const auto = others(['feet'], { ...design, product: { ...design.product, foot: { ...design.product.foot, under: [] } } });
          tips.fixes.push(...auto.map((f) => ({ ...f, choose: true })));
        }
        if (asked) tips.fixes.push(...others(['plate']));
      }
      return { layers: made(depth), foot: { floor, top }, feet: spots, tips, severed: null };
    }
  }

  const floor = minY + SINK - thickness;
  // A name with a low letter at one end would otherwise stand on that letter alone. The foot
  // reaches further along until the centre of mass is well inside it.
  const needed = (middle.y - floor) * Math.tan(((limit + SIDEWAYS_SPARE) * Math.PI) / 180);
  // A foot can only meet what begins above it.
  const met = tiers.filter((t) => t.bottom < depth);
  const edgesAt = (limit_: number) => {
    const edges = met.map((t) => lowerEdge(t.body, limit_, minY));
    return { edges, from: Math.min(...edges.map((e) => e.from)), to: Math.max(...edges.map((e) => e.to)) };
  };
  let reach = Math.min(12, Math.max(4, 0.15 * (maxY - minY)));
  let edge = edgesAt(reach);
  while (reach < maxY - minY && !(Math.min(middle.x - edge.from, edge.to - middle.x) >= needed)) {
    reach += 3;
    edge = edgesAt(reach);
  }
  met.forEach(({ carrier }, i) => (carrier.paths = union(carrier.paths, edge.edges[i]!.fill)));
  const { from, to } = edge;
  const { bottom: _, ...look } = tiers[0]!.carrier;
  const foot: Layer = { ...look, name: 'Foot', paths: box(from, floor, to, minY + SINK), top: depth };
  const angleAt = (d: number): number => leans(corners(from, to, d), [...layers, { ...foot, top: d }], floor);
  const angle = angleAt(depth);
  const deeper = angle < limit ? enough(angleAt) : null;
  return {
    layers: [...layers, foot],
    foot: { floor, top: minY + SINK },
    feet: null,
    tips: angle < limit ? { angle, fixes: deeper === null ? [] : [{ style: 'plate', depth: deeper }] } : null,
    severed: null,
  };
}

const corners = (from: number, to: number, depth: number): FloorPoint[] => [{ x: from, z: 0 }, { x: to, z: 0 }, { x: to, z: depth }, { x: from, z: depth }];

/** One foot under each part that reaches down, such as both legs of an A. Close ones become one. */
function padsOf({ parts }: Rest): { from: number; to: number }[] {
  const pads: { from: number; to: number }[] = [];
  for (const { from, to } of parts) {
    const spare = Math.max(0, PAD - (to - from)) / 2;
    const before = pads.at(-1);
    if (before && from - spare - before.to < APART) before.to = to + spare;
    else pads.push({ from: from - spare, to: to + spare });
  }
  return pads;
}

/** What fills the space between a letter and the floor. `top` is where the foot under it ends. */
function legs({ low, parts }: Rest, floor: number, top: number): Polygons {
  const [min, max] = low - top > LEG.short ? [LEG.long, LEG.max] : [LEG.min, Infinity];
  return union(
    parts.flatMap(({ from, to }) => {
      const half = Math.max(min, Math.min(max, to - from)) / 2;
      const middle = (from + to) / 2;
      return box(middle - half, floor, middle + half, low + NEAR);
    }),
  );
}
