import { boundsOf, intersect, regions, subtract, union, type Polygons } from '../geom/poly.ts';

const box = (minX: number, minY: number, maxX: number, maxY: number): Polygons => [
  [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }],
];

/** Everything straight above any part of the shape, up to `ceiling`. */
function upward(paths: Polygons, ceiling: number): Polygons {
  const columns: Polygons = paths.flatMap((path) =>
    path.flatMap((b, i) => {
      const a = path[(i + path.length - 1) % path.length]!;
      const [l, r] = a.x < b.x ? [a, b] : [b, a];
      // Nothing above the ceiling matters, and most edges are.
      if (r.x - l.x <= 1e-6 || Math.min(a.y, b.y) >= ceiling) return [];
      return [[l, r, { x: r.x, y: ceiling }, { x: l.x, y: ceiling }]];
    }),
  );
  return union(columns, paths);
}

/**
 * The part of the body near the level `low`, which can meet a foot: from where to where it
 * runs, and the shape that fills the space under it. Parts that hang higher than `limit` stay
 * free, so a tail far to the side never gets a wall under it. If all of it is higher, `from` is
 * Infinity and `to` is -Infinity.
 */
export function lowerEdge(body: Polygons, limit: number, low = boundsOf(body)!.minY): { fill: Polygons; from: number; to: number } {
  const b = boundsOf(body)!;
  const high = low + limit;
  const above = upward(body, high + 1);
  const near = intersect(above, box(b.minX - 1, high, b.maxX + 1, high + 0.5));
  const spans = regions(near).map((r) => boundsOf(r)!);
  const fill = spans.flatMap((s) => subtract(box(s.minX, low, s.maxX, high), above));
  return { fill: union(fill), from: Math.min(...spans.map((s) => s.minX)), to: Math.max(...spans.map((s) => s.maxX)) };
}

export interface FloorPoint {
  x: number;
  z: number;
}

/** The corners of the area something stands on, anticlockwise, without the ones inside. */
function hull(points: FloorPoint[]): FloorPoint[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.z - b.z);
  const cross = (o: FloorPoint, a: FloorPoint, b: FloorPoint): number => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const half = (list: FloorPoint[]): FloorPoint[] => {
    const out: FloorPoint[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(out.at(-2)!, out.at(-1)!, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** How many degrees it can lean before its centre of mass, `height` above the floor, passes the edge. */
export function tipAngle(standsOn: FloorPoint[], mass: FloorPoint, height: number): number {
  const corners = hull(standsOn);
  if (corners.length < 3) return 0;
  const inside = corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    return ((b.x - a.x) * (mass.z - a.z) - (b.z - a.z) * (mass.x - a.x)) / Math.hypot(b.x - a.x, b.z - a.z);
  });
  return Math.max(0, (Math.atan2(Math.min(...inside), height) * 180) / Math.PI);
}

/** Where layers touch a floor at `y`, seen from below: how far along and how deep each part reaches. */
export function contact(layers: { paths: Polygons; top: number; bottom?: number }[], y: number): FloorPoint[] {
  return layers.flatMap(({ paths, top, bottom = 0 }) =>
    regions(intersect(paths, box(-1e4, y, 1e4, y + 0.05))).flatMap((r) => {
      const { minX, maxX } = boundsOf(r)!;
      return [{ x: minX, z: bottom }, { x: maxX, z: bottom }, { x: minX, z: top }, { x: maxX, z: top }];
    }),
  );
}

export { box };
