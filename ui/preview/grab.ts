import { RANGE, type TextItem } from '../../core/design.ts';
import type { PreviewItem } from '../../worker/protocol.ts';

export interface Point {
  x: number;
  y: number;
}
type Place = Pick<TextItem, 'x' | 'y' | 'rotation' | 'size'>;

/** From an item's own outline to the bed. The outline may have been built at another size. */
export function toBed(p: Point, at: Place, builtSize: number): Point {
  const turn = (at.rotation * Math.PI) / 180;
  const k = at.size / builtSize;
  return { x: at.x + k * (p.x * Math.cos(turn) - p.y * Math.sin(turn)), y: at.y + k * (p.x * Math.sin(turn) + p.y * Math.cos(turn)) };
}

export function fromBed(p: Point, at: Place, builtSize: number): Point {
  const turn = (-at.rotation * Math.PI) / 180;
  const k = builtSize / at.size;
  const [dx, dy] = [p.x - at.x, p.y - at.y];
  return { x: k * (dx * Math.cos(turn) - dy * Math.sin(turn)), y: k * (dx * Math.sin(turn) + dy * Math.cos(turn)) };
}

/** True if the point is on the outline's solid part, not in a hole. */
export function inside(paths: Point[][], { x, y }: Point): boolean {
  let hit = false;
  for (const path of paths) {
    for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
      const [a, b] = [path[i]!, path[j]!];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
  }
  return hit;
}

/**
 * The item under the pointer. `level` gives the pointer's place at a height above the bed,
 * and `reach` is how near a miss still counts, because strokes are thin and fingers are not.
 */
export function itemAt(built: PreviewItem[], items: TextItem[], level: (z: number) => Point | null, reach: number): string | null {
  for (const near of [0, reach]) {
    for (const b of [...built].sort((p, q) => q.top - p.top)) {
      const item = items.find((i) => i.id === b.id);
      const p = item && level(b.top);
      if (!item || !p) continue;
      const directions = near === 0 ? [0] : [0, 45, 90, 135, 180, 225, 270, 315];
      const hit = directions.some((d) => {
        const turn = (d * Math.PI) / 180;
        return inside(b.paths, fromBed({ x: p.x + near * Math.cos(turn), y: p.y + near * Math.sin(turn) }, item, b.size));
      });
      if (hit) return b.id;
    }
  }
  return null;
}

/** True if the point is in the box around an item. */
export function inBox(b: PreviewItem, item: TextItem, p: Point): boolean {
  const { x, y } = fromBed(p, item, b.size);
  return x >= b.box.minX && x <= b.box.maxX && y >= b.box.minY && y <= b.box.maxY;
}

export interface Grab {
  kind: 'move' | 'turn' | 'size';
  /** The item and the pointer's place on the bed when the drag began. */
  start: TextItem;
  from: Point;
}

const within = (n: number, [min, max]: readonly [number, number]): number => Math.min(max, Math.max(min, n));
const angle = (p: Point, centre: Point): number => (Math.atan2(p.y - centre.y, p.x - centre.x) * 180) / Math.PI;
const distance = (p: Point, q: Point): number => Math.hypot(p.x - q.x, p.y - q.y);
/** Angles this close to a round one jump to it. */
const SNAP = 4;
const LARGEST_BY_HAND = 200;

/** What a drag to `to` changes. Always counted from the start, so rounding never adds up. */
export function grabbed({ kind, start, from }: Grab, to: Point): Partial<TextItem> {
  const tenth = (n: number): number => Math.round(n * 10) / 10;
  if (kind === 'move') {
    return { x: within(tenth(start.x + to.x - from.x), RANGE.position), y: within(tenth(start.y + to.y - from.y), RANGE.position) };
  }
  if (kind === 'turn') {
    const free = start.rotation + angle(to, start) - angle(from, start);
    const round = Math.round(free / 15) * 15;
    const chosen = Math.abs(free - round) <= SNAP && round % 45 === 0 ? round : Math.round(free);
    return { rotation: chosen - 360 * Math.round(chosen / 360) };
  }
  const factor = distance(to, start) / Math.max(0.1, distance(from, start));
  return { size: within(Math.round(start.size * factor * 2) / 2, [RANGE.size[0], LARGEST_BY_HAND]) };
}
