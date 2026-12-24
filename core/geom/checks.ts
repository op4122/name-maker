import { areaOf, boundsOf, closeGaps, intersect, offset, regions, subtract, type Polygons } from './poly.ts';

const longest = (paths: Polygons): number => {
  const b = boundsOf(paths);
  return b ? Math.max(b.maxX - b.minX, b.maxY - b.minY) : 0;
};

/** Thin places of one connected piece. */
function thinIn(paths: Polygons, min: number): Polygons {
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

/**
 * Places where a stroke is narrower than `min`. A short pointed tip does not count:
 * it only prints slightly blunter. A thin neck, a thin line or a long thin tail does.
 * Looking at one letter group at a time is many times faster for a long text.
 */
export function thinSpots(paths: Polygons, min: number): Polygons {
  return regions(paths).flatMap((piece) => thinIn(piece, min));
}

/**
 * Gaps narrower than `min`, which would close up in the print. The end of a notch does not count if it is
 * short for letters of this `size`: where two strokes meet, the notch only prints slightly shallower.
 * A gap between two letters, a hole or a deep notch in a small letter does.
 */
export function narrowGaps(paths: Polygons, min: number, size = 0): Polygons {
  if (paths.length === 0) return [];
  const closed = closeGaps(paths, min);
  return regions(subtract(closed, offset(paths, 0.01)))
    .filter((piece) => {
      const length = longest(piece);
      if (length <= 3 * min || areaOf(piece) <= 0.2 * min * min) return false;
      const openings = regions(subtract(offset(piece, 0.05), closed)).length;
      return openings !== 1 || length > size / 12;
    })
    .flat();
}

/** The least thickening, in 0.05 mm steps, that leaves no thin stroke. Null if none does. */
export function thickenNeeded(paths: Polygons, min: number): number | null {
  // The piece that was too thin last time is the likeliest to be too thin again, so it goes first.
  let worst = 0;
  const enough = (steps: number): boolean => {
    const pieces = regions(offset(paths, steps * 0.05));
    const order = [...pieces.slice(worst), ...pieces.slice(0, worst)];
    const thin = order.findIndex((piece) => thinIn(piece, min).length > 0);
    if (thin >= 0) worst = (thin + Math.min(worst, pieces.length)) % pieces.length;
    return thin < 0;
  };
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
