import { PRINT } from '../../config/print.ts';
import type { DesignErrorCode } from '../../core/design.ts';
import type { Fix } from '../../core/fixes.ts';
import { fontById } from '../../core/fonts/catalog.ts';
import type { Preview } from '../../worker/protocol.ts';

type Warning = Preview['warnings'][number];

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export function warningText(w: Warning, fontName: string, itemText: string): { title: string; detail: string } {
  const { minStroke, minGap } = PRINT.limits;
  switch (w.kind) {
    case 'loose':
      return { title: plural(w.count, 'separate piece', 'separate pieces'), detail: 'Join them before downloading, or they print as loose bits.' };
    case 'missing':
      return { title: `${fontName} cannot draw ${w.chars.join(' ')}`, detail: 'Left out of the model.' };
    case 'thin':
      return { title: plural(w.count, 'thin stroke', 'thin strokes'), detail: `Under ${minStroke} mm, so it may not print cleanly.` };
    case 'gap':
      return { title: plural(w.count, 'narrow gap', 'narrow gaps'), detail: `Under ${minGap} mm, so it may close up.` };
    case 'same-height':
      return { title: 'Crossing names are the same height', detail: 'They blend together where they cross.' };
    case 'covered':
      return { title: 'Hard to read', detail: `Taller names hide ${w.count}% of ${itemText ? `"${itemText}"` : 'this one'}, or one of its dots.` };
    case 'too-big':
      return { title: 'Larger than the print bed', detail: `The bed is ${PRINT.printer.bed.x} × ${PRINT.printer.bed.y} mm.` };
  }
}

export function fixText(fix: Fix): string {
  switch (fix.type) {
    case 'hold':
      return fix.hold === 'backing' ? 'Add a backing' : 'Add bridges';
    case 'fallback':
      return `Use ${fontById(fix.fontId)?.name ?? fix.fontId} for those words`;
    case 'remove-chars':
      return `Remove ${fix.chars.join(' ')}`;
    case 'thicken':
      return `Thicken by ${fix.by} mm`;
    case 'fill-gaps':
      return 'Fill the gaps';
    case 'raise':
      return `Raise one to ${fix.height} mm`;
    case 'place':
      return 'Move them apart';
    case 'scale':
      return 'Shrink to fit';
  }
}

export const OPEN_ERROR: Record<DesignErrorCode, { file: string; link: string }> = {
  damaged: {
    file: 'This file is damaged and cannot be opened. Your current design is unchanged.',
    link: 'This link is incomplete. Copy the whole link, or ask for it to be sent again. Your current design is unchanged.',
  },
  'not-a-design': {
    file: 'This is not a Name Maker design file. Your current design is unchanged.',
    link: 'This link does not hold a design. Your current design is unchanged.',
  },
  'newer-version': {
    file: 'This design was made with a newer version. Reload the page to update, then open it again.',
    link: 'This design was made with a newer version. Reload the page to update, then open the link again.',
  },
};
