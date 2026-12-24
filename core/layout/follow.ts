import { RANGE, type Design } from '../design.ts';
import type { Layout } from './suggest.ts';

/**
 * Moves the texts back into the layout the design follows, after their shapes changed. Heights
 * stay as they are. Returns the same design when there is nothing to move.
 */
export function follow(design: Design, layouts: Layout[]): Design {
  const layout = layouts.find((l) => l.id === design.arrange);
  if (!layout) return design;
  const within = (n: number): number => Math.min(RANGE.position[1], Math.max(RANGE.position[0], n));
  let moved = false;
  const items = design.items.map((i) => {
    const to = layout.placements.find((p) => p.itemId === i.id);
    if (!to) return i;
    const [x, y] = [within(to.x), within(to.y)];
    if (Math.abs(i.x - x) < 0.02 && Math.abs(i.y - y) < 0.02 && i.rotation === to.rotation) return i;
    moved = true;
    return { ...i, x, y, rotation: to.rotation };
  });
  return moved ? { ...design, items } : design;
}
