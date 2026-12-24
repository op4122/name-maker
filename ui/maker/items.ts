import { keepUsedFonts, MAX_ITEMS, newItem, nextId, RANGE, type Design } from '../../core/design.ts';
import type { PreviewItem } from '../../worker/protocol.ts';
import { toBed } from '../preview/grab.ts';

const COLORS = ['#1F4E5F', '#D9A441', '#C62F3B', '#3F8F5B', '#6B4FA0', '#E9722E'];

/** Adds an empty text under the others. It copies the look of `likeId` in a new colour, a little taller. */
export function addItem(design: Design, built: PreviewItem[], likeId: string): { design: Design; id: string } {
  if (design.items.length >= MAX_ITEMS) return { design, id: likeId };
  const like = design.items.find((i) => i.id === likeId) ?? design.items[0]!;
  const lowest = Math.min(
    ...design.items.map((item) => {
      const b = built.find((p) => p.id === item.id);
      if (!b) return item.y;
      const { minX, maxX, minY, maxY } = b.box;
      return Math.min(...[minX, maxX].flatMap((x) => [minY, maxY].map((y) => toBed({ x, y }, item, b.size).y)));
    }),
  );
  const id = nextId(new Set(design.items.map((i) => i.id)));
  const tallest = Math.max(...design.items.map((i) => i.height));
  const item = {
    ...newItem(id),
    fontId: like.fontId,
    size: like.size,
    thicken: like.thicken,
    color: COLORS.find((c) => design.items.every((i) => i.color !== c)) ?? COLORS[design.items.length % COLORS.length]!,
    y: Math.max(RANGE.position[0], Math.round(lowest - like.size * 0.45)),
    height: Math.min(RANGE.height[1], Math.round((tallest + 1.2) * 10) / 10),
  };
  return { design: { ...design, items: [...design.items, item] }, id };
}

/** Removes a text. The last one stays, so there is always something to type into. */
export function removeItem(design: Design, id: string): Design {
  if (design.items.length < 2) return design;
  return keepUsedFonts({ ...design, items: design.items.filter((i) => i.id !== id) });
}
