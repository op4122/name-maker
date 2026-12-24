import type { Placement } from './layout/suggest.ts';
import { RANGE, type Design, type Hold, type LayoutId, type TextItem } from './design.ts';

/** A change the app can offer. Nothing is applied until the user chooses it. */
export type Fix =
  | { type: 'hold'; hold: Hold }
  | { type: 'fallback'; itemId: string; fontId: string }
  | { type: 'remove-chars'; itemId: string; chars: string[] }
  | { type: 'thicken'; itemId: string; by: number }
  | { type: 'fill-gaps'; itemId: string }
  | { type: 'raise'; itemId: string; height: number }
  | { type: 'place'; layout: LayoutId; placements: Placement[] }
  | { type: 'foot'; depth: number }
  | { type: 'scale'; factor: number };

const tidy = (n: number): number => Math.round(n * 100) / 100;
const within = (n: number, [min, max]: readonly [number, number]): number => Math.min(max, Math.max(min, n));

/** Returns a changed copy. The design passed in is left alone. */
export function applyFix(design: Design, fix: Fix): Design {
  const edit = (itemId: string, change: (item: TextItem) => Partial<TextItem>): Design => ({
    ...design,
    items: design.items.map((i) => (i.id === itemId ? { ...i, ...change(i) } : i)),
  });
  switch (fix.type) {
    case 'hold':
      return { ...design, hold: fix.hold };
    case 'fallback':
      return edit(fix.itemId, () => ({ fallbackFontId: fix.fontId }));
    case 'remove-chars':
      return edit(fix.itemId, (i) => ({ text: fix.chars.reduce((text, c) => text.replaceAll(c, ''), i.text) }));
    case 'thicken':
      return edit(fix.itemId, (i) => ({ thicken: within(tidy(i.thicken + fix.by), RANGE.thicken) }));
    case 'fill-gaps':
      return edit(fix.itemId, () => ({ fillGaps: true }));
    case 'raise':
      return edit(fix.itemId, () => ({ height: within(tidy(fix.height), RANGE.height) }));
    case 'place':
      return {
        ...design,
        arrange: fix.layout,
        items: design.items.map((i) => {
          const to = fix.placements.find((p) => p.itemId === i.id);
          if (!to) return i;
          return { ...i, x: within(to.x, RANGE.position), y: within(to.y, RANGE.position), rotation: to.rotation, height: within(to.height, RANGE.height) };
        }),
      };
    case 'foot':
      return { ...design, product: { ...design.product, foot: { ...design.product.foot, style: 'plate', depth: within(fix.depth, RANGE.footDepth) } } };
    case 'scale': {
      // Rounded down, so the result never ends up a hair too large.
      const by = (n: number): number => Math.floor(n * fix.factor * 100) / 100;
      return {
        ...design,
        backing: { ...design.backing, margin: within(by(design.backing.margin), RANGE.backingMargin) },
        items: design.items.map((i) => ({
          ...i,
          size: within(by(i.size), RANGE.size),
          x: tidy(i.x * fix.factor),
          y: tidy(i.y * fix.factor),
          letterSpacing: tidy(i.letterSpacing * fix.factor),
        })),
      };
    }
  }
}
