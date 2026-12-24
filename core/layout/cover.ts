import { PRINT } from '../../config/print.ts';
import { areaOf, boundsOf, intersect, regions, union, type Polygons } from '../geom/poly.ts';

export interface Standing {
  paths: Polygons;
  /** How high it stands. Taller items hide lower ones where they cross. */
  height: number;
}

export interface Cover {
  /** Which item is partly hidden. */
  index: number;
  /** The hidden part of its area, from 0 to 1. */
  share: number;
  /** The most any separate piece of it, such as a dot, is hidden. */
  worstPiece: number;
  spots: Polygons;
}

/** Lists every item that is partly hidden behind taller ones. */
export function covered(items: Standing[]): Cover[] {
  return items.flatMap(({ paths, height }, index): Cover[] => {
    const box = boundsOf(paths);
    if (!box) return [];
    const above = items.filter((o) => {
      const b = o.height > height && boundsOf(o.paths);
      return b && b.minX < box.maxX && b.maxX > box.minX && b.minY < box.maxY && b.maxY > box.minY;
    });
    if (above.length === 0) return [];
    const spots = intersect(paths, union(above.flatMap((o) => o.paths)));
    if (areaOf(spots) < 0.01) return [];
    const worstPiece = Math.max(...regions(paths).map((piece) => areaOf(intersect(piece, spots)) / areaOf(piece)));
    return [{ index, share: areaOf(spots) / areaOf(paths), worstPiece, spots }];
  });
}

export interface CoverLimit {
  share: number;
  piece: number;
}
const WARN_AT: CoverLimit = { share: PRINT.limits.maxCovered, piece: PRINT.limits.maxPieceCovered };

/** A cover is a problem when much of a name is gone, or most of a dot, which changes the letter. */
export function hidesTooMuch({ share, worstPiece }: Cover, limit: CoverLimit = WARN_AT): boolean {
  return share > limit.share || worstPiece > limit.piece;
}

export function readable(items: Standing[], limit?: CoverLimit): boolean {
  return !covered(items).some((c) => hidesTooMuch(c, limit));
}
