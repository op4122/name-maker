import { simplifyPathsD } from 'clipper2-ts';
import { areaOf, boundsOf, intersect, offset, regions, union, type Bounds, type Polygons } from './poly.ts';

interface Point {
  x: number;
  y: number;
}
interface Link {
  a: Point;
  b: Point;
  distance: number;
}

/** Points closer than this cannot be told apart in a print, so searching can skip them. */
const SEARCH_DETAIL = 0.05;

function nearestOnEdges(p: Point, shape: Polygons, best: number): { point: Point; distance: number } | null {
  let found: { point: Point; distance: number } | null = null;
  for (const path of shape) {
    let a = path[path.length - 1]!;
    for (const b of path) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length2 = dx * dx + dy * dy;
      const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2));
      const x = a.x + t * dx;
      const y = a.y + t * dy;
      const distance = Math.hypot(p.x - x, p.y - y);
      if (distance < best) {
        best = distance;
        found = { point: { x, y }, distance };
      }
      a = b;
    }
  }
  return found;
}

/** The shortest link between two shapes that do not overlap. One end is always a corner point. */
function shortestLink(a: Polygons, b: Polygons, limit: number): Link | null {
  let best: Link | null = null;
  const tryFrom = (from: Polygons, to: Polygons, swap: boolean): void => {
    for (const path of from) {
      for (const p of path) {
        const hit = nearestOnEdges(p, to, best?.distance ?? limit);
        if (hit) best = swap ? { a: hit.point, b: p, distance: hit.distance } : { a: p, b: hit.point, distance: hit.distance };
      }
    }
  };
  tryFrom(a, b, false);
  tryFrom(b, a, true);
  return best;
}

/**
 * Slides a link to the middle of the stretch where the two shapes are equally close,
 * so a bar between two flat sides sits centred instead of hanging off a corner.
 */
function centred(link: Link, a: Polygons, b: Polygons): Link {
  const reach = link.distance / 2 + 0.05;
  const zone = regions(intersect(offset(a, reach), offset(b, reach))).sort((p, q) => areaOf(q) - areaOf(p))[0];
  const box = zone && boundsOf(zone);
  if (!box) return link;
  const middle = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  const onA = nearestOnEdges(middle, a, Infinity)!.point;
  const onB = nearestOnEdges(middle, b, Infinity)!.point;
  const distance = Math.hypot(onB.x - onA.x, onB.y - onA.y);
  // On a bent zone the middle can miss both shapes. Then the shortest link stands.
  return distance <= link.distance + 0.2 ? { a: onA, b: onB, distance } : link;
}

function boxDistance(a: Bounds, b: Bounds): number {
  return Math.hypot(Math.max(0, a.minX - b.maxX, b.minX - a.maxX), Math.max(0, a.minY - b.maxY, b.minY - a.maxY));
}

/** A straight bar along a link that reaches into the shapes at both ends. */
function bar({ a, b, distance }: Link, width: number): Point[] {
  const ux = distance > 1e-6 ? (b.x - a.x) / distance : 1;
  const uy = distance > 1e-6 ? (b.y - a.y) / distance : 0;
  const reach = width / 2;
  const half = width / 2;
  const at = (p: Point, along: number, across: number): Point => ({
    x: p.x + ux * along - uy * across,
    y: p.y + uy * along + ux * across,
  });
  return [at(a, -reach, -half), at(b, reach, -half), at(b, reach, half), at(a, -reach, half)];
}

/**
 * Finds the shortest set of bars that turns separate pieces into one: always linking the
 * nearest piece not yet reached, so a dot ends up tied to its own letter.
 * Each bar is returned on its own.
 */
export function bridge(paths: Polygons, width: number): { bridges: Polygons[]; count: number } {
  const pieces = regions(paths);
  if (pieces.length < 2) return { bridges: [], count: 0 };
  const shapes = pieces.map((p) => simplifyPathsD(p, SEARCH_DETAIL, true));
  const boxes = shapes.map((s) => boundsOf(s)!);

  const nearest: (Link | null)[] = shapes.map(() => null);
  const from = shapes.map(() => 0);
  const waiting = new Set(shapes.keys());
  const bars: Point[][] = [];
  let latest = 0;
  waiting.delete(0);
  while (waiting.size > 0) {
    let next = -1;
    for (const i of waiting) {
      const known = nearest[i]?.distance ?? Infinity;
      if (boxDistance(boxes[latest]!, boxes[i]!) < known) {
        const link = shortestLink(shapes[latest]!, shapes[i]!, known);
        if (link) {
          nearest[i] = link;
          from[i] = latest;
        }
      }
      if (next < 0 || nearest[i]!.distance < nearest[next]!.distance) next = i;
    }
    bars.push(bar(centred(nearest[next]!, shapes[from[next]!]!, shapes[next]!), width));
    waiting.delete(next);
    latest = next;
  }
  return { bridges: bars.map((b) => [b]), count: bars.length };
}

/** Backing edges are gentle curves, so they can be drawn with fewer points than letters. */
const PLATE_DETAIL = 0.03;

/** A plate that follows the outline at a distance, always in one piece and without holes. */
export function backing(paths: Polygons, margin: number): Polygons {
  if (paths.length === 0) return [];
  // Growing by twice the margin and shrinking by one also rounds off the notches between letters.
  const around = (shape: Polygons, by: number): Polygons => {
    const grown = offset(simplifyPathsD(shape, PLATE_DETAIL, true), by + margin, PLATE_DETAIL);
    const plate = offset(simplifyPathsD(grown, PLATE_DETAIL, true), -margin, PLATE_DETAIL);
    return union(regions(plate).map((r) => r[0]!));
  };
  const plate = around(union(paths), margin + PLATE_DETAIL);
  const { bridges, count } = bridge(plate, Math.max(6, 2 * margin));
  return count === 0 ? plate : around(union(plate, bridges.flat()), 0);
}
