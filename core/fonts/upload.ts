import { toBase64 } from '../base64.ts';
import { ownFontId, type UploadedFont } from './own.ts';
import { openFont } from './store.ts';
import { glyphOutline } from '../text/outline.ts';

export type { UploadedFont };
/** Larger files make designs too heavy to save and send. */
export const MAX_FONT_BYTES = 8 * 1024 * 1024;

export type UploadErrorCode = 'web-font' | 'collection' | 'not-a-font' | 'too-big';
export class UploadError extends Error {
  readonly code: UploadErrorCode;
  constructor(code: UploadErrorCode) {
    super(code);
    this.name = 'UploadError';
    this.code = code;
  }
}

/** Checks a font file and prepares it for a design, or throws an UploadError. */
export function readUpload(fileName: string, bytes: Uint8Array): UploadedFont {
  if (bytes.length > MAX_FONT_BYTES) throw new UploadError('too-big');
  const kind = String.fromCharCode(...bytes.subarray(0, 4));
  if (kind === 'wOFF' || kind === 'wOF2') throw new UploadError('web-font');
  if (kind === 'ttcf') throw new UploadError('collection');
  if (!['\0\x01\0\0', 'OTTO', 'true'].includes(kind) || !draws(bytes)) throw new UploadError('not-a-font');
  const data = toBase64(bytes);
  const name = fileName.replace(/\.[^.]*$/, '').trim().slice(0, 60) || 'My font';
  return { id: ownFontId(data), name, data };
}

/** True if at least one character of the font has a shape. */
function draws(bytes: Uint8Array): boolean {
  try {
    const font = openFont('check', bytes);
    return [...font.face.collectUnicodes()].slice(0, 400).some((cp) => {
      const glyph = font.hb.glyph(cp);
      return glyph ? glyphOutline(font, glyph, 40 / font.unitsPerEm).length > 0 : false;
    });
  } catch {
    return false;
  }
}
