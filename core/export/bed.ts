import { PRINT } from '../../config/print.ts';

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface Placement {
  /** How far to move the whole layout so that it sits well on the bed. */
  x: number;
  y: number;
  /** The front left corner of Bambu Studio's purge tower. */
  tower: { x: number; y: number };
  /** False if the layout is so large that the tower overlaps it. Always true for one colour. */
  towerFits: boolean;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

/**
 * Puts the layout in the middle of the bed. Several colours can use both nozzles and need a purge
 * tower, so the layout then moves as far as it takes to keep both within reach of both nozzles.
 * A layout too large for that stays in the middle, and Bambu Studio points out the overlap.
 */
export function placeOnBed(box: Box, colors: number): Placement {
  const { bed, bothNozzles, purgeTower } = PRINT.printer;
  const { fromX, toX } = bothNozzles;
  const room = purgeTower.size + 2 * purgeTower.margin;
  const [width, depth] = [box.maxX - box.minX, box.maxY - box.minY];
  let left = (bed.x - width) / 2;
  let front = (bed.y - depth) / 2;
  let beside = false;
  let towerFits = true;

  if (colors > 1) {
    if (width <= toX - fromX) left = clamp(left, fromX, toX - width);
    if (depth + room <= bed.y) {
      front = Math.min(front, bed.y - room - depth);
    } else if (width + room <= toX - fromX) {
      left = Math.min(left, toX - room - width);
      beside = true;
    } else {
      towerFits = false;
    }
  }

  const corner = beside
    ? { x: left + width, y: front + (depth - room) / 2 }
    : { x: clamp(left + (width - room) / 2, fromX, toX - room), y: Math.min(front + depth, bed.y - room) };
  return {
    x: left - box.minX,
    y: front - box.minY,
    tower: { x: corner.x + purgeTower.margin, y: corner.y + purgeTower.margin },
    towerFits,
  };
}
