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

interface Shape {
  paths: Polygons;
  box: Bounds;
}

/** The shortest link between two shapes that do not overlap. One end is always a corner point. */
function shortestLink(a: Shape, b: Shape): Link {
  let best: Link = { a: { x: 0, y: 0 }, b: { x: 0, y: 0 }, distance: Infinity };
  const tryFrom = (from: Shape, to: Shape, swap: boolean): void => {
    for (const path of from.paths) {
      for (const p of path) {
        // A corner that is too far from the whole box cannot be closer to an edge inside it.
        if (boxDistance({ minX: p.x, maxX: p.x, minY: p.y, maxY: p.y }, to.box) >= best.distance) continue;
        const hit = nearestOnEdges(p, to.paths, best.distance);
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
 * Finds the shortest set of bars that turns separate pieces into one, always adding the
 * shortest link that joins two groups, so a dot ends up tied to its own letter.
 * Each bar is returned on its own. Pieces that are `held` by something else need no bar between them.
 */
export function bridge(paths: Polygons, width: number, held: (piece: Polygons) => boolean = () => false): { bridges: Polygons[]; count: number } {
  const pieces = regions(paths);
  const shapes = pieces.map((r): Shape => {
    const simple = simplifyPathsD(r, SEARCH_DETAIL, true);
    return { paths: simple, box: boundsOf(simple)! };
  });

  // Boxes are never further apart than the shapes in them, so their distance is a quick lower
  // bound. The exact distance is only worked out for pairs that could be the next shortest link.
  const pairs: { i: number; j: number; atLeast: number }[] = [];
  for (let i = 0; i < shapes.length; i++) {
    for (let j = i + 1; j < shapes.length; j++) pairs.push({ i, j, atLeast: boxDistance(shapes[i]!.box, shapes[j]!.box) });
  }
  pairs.sort((p, q) => p.atLeast - q.atLeast);

  // Held pieces start as one group.
  const first = shapes.length > 1 ? pieces.findIndex(held) : -1;
  const group = pieces.map((piece, i) => (first >= 0 && i > first && held(piece) ? first : i));
  const needed = new Set(group).size - 1;
  const measured: { i: number; j: number; link: Link }[] = [];
  const bars: Point[][] = [];
  let next = 0;
  while (bars.length < needed) {
    const shortest = measured[measured.length - 1];
    const pair = pairs[next];
    if (pair && pair.atLeast < (shortest?.link.distance ?? Infinity)) {
      next++;
      if (group[pair.i] === group[pair.j]) continue;
      const link = shortestLink(shapes[pair.i]!, shapes[pair.j]!);
      // Kept sorted with the shortest last.
      let at = measured.length;
      while (at > 0 && measured[at - 1]!.link.distance < link.distance) at--;
      measured.splice(at, 0, { i: pair.i, j: pair.j, link });
      continue;
    }
    const { i, j, link } = measured.pop()!;
    if (group[i] === group[j]) continue;
    bars.push(bar(centred(link, shapes[i]!.paths, shapes[j]!.paths), width));
    const [keep, merge] = [group[i]!, group[j]!];
    for (let k = 0; k < group.length; k++) if (group[k] === merge) group[k] = keep;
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
