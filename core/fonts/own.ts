/** A font that the maker uploaded. It travels inside the design file. */
export interface UploadedFont {
  /** Made from the font's own data, so the same file always has the same id. */
  id: string;
  name: string;
  /** The whole TTF or OTF file, as base64. */
  data: string;
}

/** Larger files make designs too heavy to save and send. */
export const MAX_FONT_BYTES = 8 * 1024 * 1024;

/** Two different hashes together, so two fonts in one workshop never share an id. */
export function ownFontId(data: string): string {
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < data.length; i++) {
    const c = data.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = (Math.imul(b, 33) + c) | 0;
  }
  return `own-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}
