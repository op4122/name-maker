import { PRINT } from '../../config/print.ts';
import { RANGE, type Design, type TextItem } from '../design.ts';
import { backing, bridge } from '../geom/connect.ts';
import { areaOf, boundsOf, intersect, offset, union, type Polygons } from '../geom/poly.ts';
import type { Layer } from '../solid/fused.ts';
import { massOf } from '../solid/mass.ts';
import { addRing } from './ring.ts';
import { box, contact, lowerEdge, tipAngle } from './stand.ts';

export interface Shape {
  item: TextItem;
  paths: Polygons;
}

export interface Assembly {
  /** In the order that parts keep shared space. */
  layers: Layer[];
  ring: { x: number; y: number } | null;
  foot: { floor: number; top: number } | null;
  /** Set when a stand may fall over: how far it can lean, and the foot depth that would help. */
  tips: { angle: number; depth: number | null } | null;
}

export const label = (item: TextItem): string => item.text.replace(/\s+/g, ' ').trim().slice(0, 40);

/** Letters, outline, backing or bridges, and what the product adds. `shapes` run from low to high. */
export function assemble(design: Design, shapes: Shape[], footprint: Polygons, base: number): Assembly {
  const made = assembled(design, shapes, footprint, base);
  return { ...made, layers: made.layers.filter((l) => l.paths.length > 0) };
}

function assembled(design: Design, shapes: Shape[], footprint: Polygons, base: number): Assembly {
  const { outline, product } = design;
  const lowest = shapes[0]!.item;
  const layers: Layer[] = shapes.map(({ item, paths }) => ({ name: label(item), color: item.color, paths, top: base + item.height }));

  let body = footprint;
  if (outline.show) {
    // The rim stays under the letters, however low they are set.
    const height = Math.max(0.2, Math.min(outline.height, lowest.height - PRINT.limits.minStep));
    body = offset(footprint, outline.margin);
    layers.unshift({ name: 'Outline', color: outline.color, paths: body, top: base + height });
  }

  /** The layer that carries a ring or meets a foot. */
  let carrier: Layer;
  if (design.hold === 'backing') {
    body = backing(body, design.backing.margin);
    carrier = { name: 'Backing', color: design.backing.color, paths: body, top: base };
    layers.unshift(carrier);
  } else {
    if (design.hold === 'bridges') {
      const bars = bridges(design, shapes, body);
      layers.push(...bars);
      body = union(body, bars.flatMap((b) => b.paths));
    }
    // It continues what lies outermost: the rim if there is one, else the lowest letters.
    carrier = outline.show ? { ...layers[0]!, paths: [] } : { name: label(lowest), color: lowest.color, paths: [], top: lowest.height };
    if (product.kind !== 'plain') layers.push(carrier);
  }

  if (product.kind === 'keychain') {
    const { paths, centre } = addRing(body, massOf(layers), product.ring);
    carrier.paths = union(carrier.paths, paths);
    return { layers, ring: centre, foot: null, tips: null };
  }
  if (product.kind === 'stand') {
    return { ring: null, ...stand(design, layers, carrier, body) };
  }
  return { layers, ring: null, foot: null, tips: null };
}

/** Bars between loose pieces, each in the colour of the item it holds on to most. */
function bridges(design: Design, shapes: Shape[], paths: Polygons): Layer[] {
  const top = shapes[0]!.item.height * design.bridge.heightRatio;
  const barsOf = new Map<Shape, Polygons>();
  for (const bar of bridge(paths, design.bridge.width).bridges) {
    const owner =
      shapes.length === 1
        ? shapes[0]!
        : shapes
            .map((s) => ({ s, area: areaOf(intersect(bar, s.paths)) }))
            .reduce((best, next) => (next.area > best.area ? next : best)).s;
    barsOf.set(owner, [...(barsOf.get(owner) ?? []), ...bar]);
  }
  return [...barsOf].map(([{ item }, bars]) => ({ name: label(item), color: item.color, paths: union(bars), top }));
}

/** Nothing under this cut remains on a flat edge. */
const TRIM = 1;
/** How far the foot reaches into the body, so that they print as one. */
const SINK = 0.5;
/** Degrees more than the limit to keep free to the left and right. */
const SIDEWAYS_SPARE = 4;

function stand(design: Design, layers: Layer[], carrier: Layer, body: Polygons): Omit<Assembly, 'ring'> {
  const { style, depth, thickness } = design.product.foot;
  const { minX, maxX, minY, maxY } = boundsOf(body)!;
  const limit = PRINT.limits.minTipAngle;

  if (style === 'flat') {
    const floor = minY + TRIM;
    const above = box(minX - 1, floor, maxX + 1, maxY + 1);
    const cut = layers.map((l) => ({ ...l, paths: intersect(l.paths, above) })).filter((l) => l.paths.length > 0);
    const mass = massOf(cut);
    const angle = tipAngle(contact(cut, floor), mass, mass.y - floor);
    // A foot is always steadier, so it is what to offer.
    return { layers: cut, foot: { floor, top: floor }, tips: angle < limit ? { angle, depth } : null };
  }

  const floor = minY + SINK - thickness;
  // A name with a low letter at one end would otherwise stand on that letter alone. The foot
  // reaches further along until the centre of mass is well inside it.
  const middle = massOf(layers);
  const needed = (middle.y - floor) * Math.tan(((limit + SIDEWAYS_SPARE) * Math.PI) / 180);
  let reach = Math.min(12, Math.max(4, 0.15 * (maxY - minY)));
  let edge = lowerEdge(body, reach);
  while (reach < maxY - minY && Math.min(middle.x - edge.from, edge.to - middle.x) < needed) {
    reach += 3;
    edge = lowerEdge(body, reach);
  }
  const { fill, from, to } = edge;
  carrier.paths = union(carrier.paths, fill);
  const foot = { ...carrier, name: 'Foot', paths: box(from, floor, to, minY + SINK), top: depth };
  const all = [...layers, foot];
  const angleAt = (d: number): number => {
    const mass = massOf([...layers, { ...foot, top: d }]);
    return tipAngle([{ x: from, z: 0 }, { x: to, z: 0 }, { x: to, z: d }, { x: from, z: d }], mass, mass.y - floor);
  };
  const angle = angleAt(depth);
  let deeper: number | null = null;
  if (angle < limit) {
    for (let d = Math.ceil((depth + 1) / 5) * 5; d <= RANGE.footDepth[1] && deeper === null; d += 5) if (angleAt(d) >= limit + 0.5) deeper = d;
  }
  return { layers: all, foot: { floor, top: minY + SINK }, tips: angle < limit ? { angle, depth: deeper } : null };
}
