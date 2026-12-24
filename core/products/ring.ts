import type { Product } from '../design.ts';
import { areaOf, boundsOf, closeGaps, intersect, subtract, transform, union, type Polygons } from '../geom/poly.ts';

interface Point {
  x: number;
  y: number;
}

const TURN = { top: 0, left: -90, right: 90 } as const;
const circle = (c: Point, radius: number): Polygons => {
  const steps = Math.max(48, Math.ceil(radius * 16));
  return [Array.from({ length: steps }, (_, i) => ({ x: c.x + radius * Math.cos((2 * Math.PI * i) / steps), y: c.y + radius * Math.sin((2 * Math.PI * i) / steps) }))];
};
const box = (minX: number, minY: number, maxX: number, maxY: number): Polygons => [
  [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }],
];
/** How far a neck may reach down into a valley between letters, in steps. */
const REACH = 40;

/**
 * A ring for a keychain, with a neck that ties it to the body. It sits in line with the
 * centre of mass, so the piece hangs level. The hole stays clear of the whole body, so it
 * can never cut a letter. `body` must be in one piece.
 */
export function addRing(body: Polygons, mass: Point, { place, hole, wall }: Product['ring']): { paths: Polygons; centre: Point } {
  // Everything is worked out as if the ring were on top, and turned back at the end.
  const turned = transform(body, 0, 0, TURN[place]);
  const x = transform([[mass]], 0, 0, TURN[place])[0]![0]!.x;
  const outer = hole / 2 + wall;
  const all = boundsOf(turned)!;
  const column = (half: number): Polygons => intersect(turned, box(x - half, all.minY - 1, x + half, all.maxY + 1));

  const top = boundsOf(column(outer + 2))?.maxY ?? all.maxY;
  const centre = { x, y: top + hole / 2 };
  const half = outer * 0.7;
  let foot = Math.min(top, boundsOf(column(half))?.maxY ?? top) - wall;
  const neck = (): Polygons => box(x - half, foot, x + half, centre.y);
  // Lowered until it holds on properly, not just by a corner of a slope.
  for (let i = 0; i < REACH && areaOf(intersect(neck(), turned)) < 1.2 * half * wall; i++) foot -= 1;

  const added = union(circle(centre, outer), neck());
  // Round off the inner corners where the neck meets the body, where a ring would break first.
  const around = box(x - 2 * outer, foot - 2, x + 2 * outer, centre.y + outer + 1);
  const smooth = intersect(closeGaps(union(added, intersect(turned, around)), 2 * wall), around);
  const paths = subtract(union(added, smooth), circle(centre, hole / 2));
  const back = (p: Polygons): Polygons => transform(p, 0, 0, -TURN[place]);
  return { paths: back(paths), centre: back([[centre]])[0]![0]! };
}
