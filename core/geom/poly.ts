import {
  EndType,
  FillRule,
  JoinType,
  PolyTreeD,
  ClipType,
  areaPathsD,
  booleanOpDWithPolyTree,
  differenceD,
  inflatePathsD,
  intersectD,
  simplifyPathsD,
  unionD,
  type PathsD,
  type PolyPathD,
} from 'clipper2-ts';

export type { PathsD };
export type Polygons = PathsD;

/** Decimal places kept, in mm. A tenth of a micron. */
const DIGITS = 4;
/** Curves are flattened to within this distance, in mm. */
export const CURVE_TOLERANCE = 0.01;

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function boundsOf(paths: Polygons): Bounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const path of paths) {
    for (const { x, y } of path) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return minX <= maxX ? { minX, minY, maxX, maxY } : null;
}

export function areaOf(paths: Polygons): number {
  return areaPathsD(paths);
}

export function union(paths: Polygons, other: Polygons = []): Polygons {
  return paths.length + other.length === 0 ? [] : unionD([...paths, ...other], FillRule.NonZero, DIGITS);
}
export function subtract(a: Polygons, b: Polygons): Polygons {
  if (a.length === 0) return [];
  return b.length === 0 ? a : differenceD(a, b, FillRule.NonZero, DIGITS);
}
export function intersect(a: Polygons, b: Polygons): Polygons {
  return a.length === 0 || b.length === 0 ? [] : intersectD(a, b, FillRule.NonZero, DIGITS);
}

/** Grows (or with a negative distance shrinks) a shape, with round corners. */
export function offset(paths: Polygons, distance: number, tolerance: number = CURVE_TOLERANCE): Polygons {
  if (paths.length === 0 || distance === 0) return paths;
  return inflatePathsD(paths, distance, JoinType.Round, EndType.Polygon, 2, DIGITS, tolerance);
}

/** Merges overlaps and drops points and specks too small to print. */
export function clean(paths: Polygons): Polygons {
  const merged = union(simplifyPathsD(union(paths), CURVE_TOLERANCE / 2, true));
  return merged.filter((p) => Math.abs(areaPathsD([p])) > 0.005);
}

/** Splits a shape into its separate pieces. Each piece is an outline and its holes. */
export function regions(paths: Polygons): Polygons[] {
  if (paths.length === 0) return [];
  const tree = new PolyTreeD();
  booleanOpDWithPolyTree(ClipType.Union, paths, null, tree, FillRule.NonZero, DIGITS);
  const out: Polygons[] = [];
  const visit = (outer: PolyPathD): void => {
    const piece: Polygons = [outer.poly!];
    for (let i = 0; i < outer.count; i++) {
      const hole = outer.child(i);
      piece.push(hole.poly!);
      for (let j = 0; j < hole.count; j++) visit(hole.child(j));
    }
    out.push(piece);
  };
  for (let i = 0; i < tree.count; i++) visit(tree.child(i));
  return out;
}

export function transform(paths: Polygons, dx: number, dy: number, degrees = 0): Polygons {
  const a = (degrees * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return paths.map((p) => p.map(({ x, y }) => ({ x: x * cos - y * sin + dx, y: x * sin + y * cos + dy })));
}

/** Fills every gap narrower than `width` and leaves the rest of the outline alone. */
export function closeGaps(paths: Polygons, width: number): Polygons {
  return union(paths, offset(offset(union(paths), width / 2), -width / 2));
}
