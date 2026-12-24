import type { LetterRef } from '../design.ts';
import { boundsOf, type Polygons } from '../geom/poly.ts';

/** Where a foot can go under one letter. */
export interface Rest extends LetterRef {
  /** The lowest level of the letter that nothing else is under. */
  low: number;
  /** From where to where the letter comes near that level. */
  from: number;
  to: number;
  /** The parts in between that really are near it, such as the two legs of an A. */
  parts: { from: number; to: number }[];
}

/** How finely the lower side of the letters is looked at. */
const STEP = 0.2;
/** A letter rests on everything that is at most this much higher than its lowest point. */
export const NEAR = 1.2;
/** How much room a foot needs to both sides on its way past other letters. */
const ROOM = 2.5;

/** The lowest level of a shape at every step from `start` on. Infinity where there is nothing. */
function underside(paths: Polygons, start: number, steps: number): Float64Array {
  const low = new Float64Array(steps).fill(Infinity);
  for (const path of paths) {
    let a = path[path.length - 1]!;
    for (const b of path) {
      const [l, r] = a.x < b.x ? [a, b] : [b, a];
      const last = Math.min(steps - 1, Math.floor((r.x - start) / STEP));
      for (let i = Math.max(0, Math.ceil((l.x - start) / STEP)); i <= last; i++) {
        const along = r.x === l.x ? 0 : (start + i * STEP - l.x) / (r.x - l.x);
        const y = l.y + along * (r.y - l.y);
        if (y < low[i]!) low[i] = y;
      }
      a = b;
    }
  }
  return low;
}

/**
 * The places under each letter where a foot can reach it from the floor. A letter that stands
 * behind or above another one has none. `body` holds everything that can be in the way.
 */
export function restingPlaces(letters: (LetterRef & { paths: Polygons; thicken: number })[], body: Polygons): Rest[] {
  const all = boundsOf(body);
  if (!all) return [];
  const steps = Math.ceil((all.maxX - all.minX) / STEP) + 1;
  const lowest = underside(body, all.minX, steps);
  return letters.flatMap(({ item, letter, paths, thicken }): Rest[] => {
    const own = underside(paths, all.minX, steps);
    // Thickening moves the edge of a letter, and a slope by more than that.
    const isOwn = (i: number): boolean => own[i]! < Infinity && own[i]! <= lowest[i]! + 0.3 + 3 * thicken;
    const side = Math.round(ROOM / STEP);
    const reachable = (i: number): boolean => {
      if (!isOwn(i)) return false;
      for (let j = Math.max(0, i - side); j <= Math.min(steps - 1, i + side); j++) if (!isOwn(j) && lowest[j]! < lowest[i]! - NEAR) return false;
      return true;
    };
    const open = Array.from({ length: steps }, (_, i) => reachable(i));
    let at = -1;
    for (let i = 0; i < steps; i++) if (open[i] && (at < 0 || lowest[i]! < lowest[at]!)) at = i;
    if (at < 0) return [];
    const low = lowest[at]!;
    const near = (i: number): boolean => open[i]! && lowest[i]! <= low + NEAR;
    // Outwards from the lowest point, until something else hangs lower.
    let [first, last] = [at, at];
    while (first > 0 && lowest[first - 1]! >= low - 0.3) first--;
    while (last < steps - 1 && lowest[last + 1]! >= low - 0.3) last++;
    const parts: Rest['parts'] = [];
    for (let i = first; i <= last; i++) {
      if (!near(i)) continue;
      const x = all.minX + i * STEP;
      const before = parts.at(-1);
      if (before && x - before.to < 1.5 * STEP) before.to = x;
      else parts.push({ from: x, to: x });
    }
    return [{ item, letter, low, from: parts[0]!.from, to: parts.at(-1)!.to, parts }];
  });
}

/**
 * Picks the letters for the feet: with the centre of mass well between them, the shortest way
 * down, and not all in the middle. The lowest letter always has one.
 */
export function chooseRests(rests: Rest[], mass: { x: number }, needed: number, width: number): Rest[] {
  const floor = Math.min(...rests.map((r) => r.low));
  let best: { rests: Rest[]; cost: number } | null = null;
  for (const left of rests) {
    for (const right of rests) {
      if (right.to < left.to || right.from < left.from) continue;
      const room = Math.min(mass.x - left.from, right.to - mass.x);
      const gaps = left === right ? left.low - floor : left.low + right.low - 2 * floor;
      const narrow = Math.max(0, 0.9 * width - (right.to - left.from));
      // Falling over is far worse than long legs or a narrow stance.
      const cost = gaps + 0.15 * narrow + 100 * Math.max(0, needed - room);
      if (!best || cost < best.cost) best = { rests: left === right ? [left] : [left, right], cost };
    }
  }
  if (!best) return [];
  // The lowest letter would hover just above the floor if all feet were under higher ones.
  const near = (r: Rest): boolean => r.low <= floor + NEAR;
  return best.rests.some(near) ? best.rests : [...best.rests, rests.find((r) => r.low === floor)!];
}
