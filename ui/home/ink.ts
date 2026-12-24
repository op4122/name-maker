import type { Design } from '../../core/design.ts';
import { resized } from '../../core/products/start.ts';
import { family } from '../maker/fontFace.ts';

/** The first letter decides which way a name with both scripts runs. */
export const isRtl = (text: string): boolean => /^\P{L}*\p{Script=Arabic}/u.test(text);

/** How far the ink reaches from the point where the text starts, for letters of size 1. */
export function inkOf(text: string, fontId: string): Record<'left' | 'right' | 'above' | 'below', number> | null {
  const pen = document.createElement('canvas').getContext('2d');
  if (!pen) return null;
  pen.font = `100px "${family({ id: fontId })}"`;
  pen.direction = isRtl(text) ? 'rtl' : 'ltr';
  pen.textAlign = 'start';
  const m = pen.measureText(text);
  const ink = { left: m.actualBoundingBoxLeft / 100, right: m.actualBoundingBoxRight / 100, above: m.actualBoundingBoxAscent / 100, below: m.actualBoundingBoxDescent / 100 };
  return ink.left + ink.right > 0 && ink.above + ink.below > 0 ? ink : null;
}

/** No name starts wider than this, in mm. It leaves room on the bed for a backing and a foot. */
const WIDEST = 200;
/** A long name starts smaller, so that nobody is met by a warning. */
export function fitted(design: Design): Design {
  const wide = design.items.map(({ text, fontId, size }) => {
    const ink = inkOf(text, fontId);
    return ink ? (ink.left + ink.right) * size : 0;
  });
  const by = WIDEST / Math.max(...wide);
  return by < 1 ? { ...design, items: resized(design.items, by * Math.max(...design.items.map((i) => i.size))) } : design;
}
