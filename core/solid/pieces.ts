import { areaOf, boundsOf, intersect, regions, type Bounds, type Polygons } from '../geom/poly.ts';
import type { Layer } from './fused.ts';

const apart = (a: Bounds, b: Bounds): boolean => a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY;

/** How many separate solids the layers would make. Much quicker than building them. */
export function piecesOf(layers: Layer[]): number {
  const parts = layers.flatMap(({ paths, bottom = 0, top }) => regions(paths).map((r): { paths: Polygons; box: Bounds; bottom: number; top: number } => ({ paths: r, box: boundsOf(r)!, bottom, top })));
  const group = parts.map((_, i) => i);
  parts.forEach((a, i) => {
    parts.slice(0, i).forEach((b, j) => {
      if (group[i] === group[j] || a.bottom > b.top + 1e-6 || b.bottom > a.top + 1e-6 || apart(a.box, b.box)) return;
      if (areaOf(intersect(a.paths, b.paths)) < 0.01) return;
      const [keep, merge] = [group[j]!, group[i]!];
      group.forEach((g, k) => (group[k] = g === merge ? keep : g));
    });
  });
  return new Set(group).size;
}
