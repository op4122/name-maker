import { areaOf, boundsOf, closeGaps, intersect, offset, regions, subtract, type Polygons } from './poly.ts';

const longest = (paths: Polygons): number => {
  const b = boundsOf(paths);
  return b ? Math.max(b.maxX - b.minX, b.maxY - b.minY) : 0;
};

/**
 * Places where a stroke is narrower than `min`. A short pointed tip does not count:
 * it only prints slightly blunter. A thin neck, a thin line or a long thin tail does.
 */
export function thinSpots(paths: Polygons, min: number): Polygons {
  if (paths.length === 0) return [];
  const r = min / 2 - 0.005;
  // What a round pen of the smallest width can reach.
  const reachable = offset(offset(paths, -r), r);
  const left = regions(subtract(paths, offset(reachable, 0.03)));
  return left
    .filter((piece) => {
      if (areaOf(piece) < 0.1 * min * min) return false;
      const contacts = regions(intersect(offset(piece, 0.08), reachable)).length;
      return contacts !== 1 || longest(piece) > 3 * min;
    })
    .flat();
}

/** Gaps narrower than `min`, which would close up in the print. */
export function narrowGaps(paths: Polygons, min: number): Polygons {
  if (paths.length === 0) return [];
  const filled = subtract(closeGaps(paths, min), offset(paths, 0.01));
  return regions(filled)
    .filter((piece) => longest(piece) > 3 * min && areaOf(piece) > 0.2 * min * min)
    .flat();
}

/** The least thickening, in 0.05 mm steps, that leaves no thin stroke. Null if none does. */
export function thickenNeeded(paths: Polygons, min: number): number | null {
  const enough = (steps: number): boolean => thinSpots(offset(paths, steps * 0.05), min).length === 0;
  let high = Math.ceil(min / 2 / 0.05) + 2;
  if (enough(0)) return 0;
  if (!enough(high)) return null;
  let low = 0;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (enough(mid)) high = mid;
    else low = mid;
  }
  return Math.round(high * 5) / 100;
}
