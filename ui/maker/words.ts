import { PRINT } from '../../config/print.ts';
import type { DesignErrorCode } from '../../core/design.ts';
import type { Fix } from '../../core/fixes.ts';
import { fontById } from '../../core/fonts/catalog.ts';
import { MAX_FONT_BYTES } from '../../core/fonts/own.ts';
import type { UploadErrorCode } from '../../core/fonts/upload.ts';
import type { LayoutId } from '../../core/design.ts';
import type { StartId } from '../../core/products/start.ts';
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
    case 'tips':
      return { title: 'May fall over', detail: `By calculation it tips over when it leans ${w.count}°. This is a guide, not a tested result.` };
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
    case 'foot':
      return `Use a ${fix.depth} mm foot`;
    case 'scale':
      return 'Shrink to fit';
  }
}

/** `error` is null when the file could not even be read. */
export function uploadErrorText(error: { reason: string; message: string } | null): string {
  if (error?.reason === 'network') return 'The font could not be checked. Check your connection.';
  if (error?.reason !== 'upload') return 'The font file could not be read. Try choosing it again.';
  switch (error.message as UploadErrorCode) {
    case 'web-font':
      return 'This font file is made for web pages. Choose the TTF or OTF file of the font.';
    case 'collection':
      return 'This file holds several fonts. Choose a TTF or OTF file with one font.';
    case 'too-big':
      return `This font is larger than ${MAX_FONT_BYTES / 1024 / 1024} MB, which makes designs too heavy to save.`;
    case 'not-a-font':
      return 'This is not a working TTF or OTF font file.';
  }
}

export const START_NAME: Record<StartId, string> = {
  stand: 'Name stand',
  'two-names': 'Two languages',
  initial: 'Big initial',
  keychain: 'Keychain',
  plain: 'Plain name',
};

export const LAYOUT_NAME: Record<LayoutId, string> = {
  across: 'Across the letter',
  overlap: 'Overlapping',
  cross: 'Crossed',
  stack: 'One above the other',
  row: 'Side by side',
};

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
