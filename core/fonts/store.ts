import * as hb from 'harfbuzzjs';
import { fromBase64 } from '../base64.ts';
import { fontById, fontPath } from './catalog.ts';
import type { UploadedFont } from './own.ts';

export interface LoadedFont {
  id: string;
  hb: hb.Font;
  face: hb.Face;
  unitsPerEm: number;
  /** Distance between two baselines, in font units. */
  lineHeight: number;
  canDraw(char: string): boolean;
}

/** Loads each font once and keeps it. */
export class FontStore {
  private readonly load: (path: string) => Promise<Uint8Array>;
  private readonly fonts = new Map<string, Promise<LoadedFont>>();

  constructor(load: (path: string) => Promise<Uint8Array>) {
    this.load = load;
  }

  get(id: string): Promise<LoadedFont> {
    let font = this.fonts.get(id);
    if (!font) {
      font = this.open(id);
      // A failed download must not be remembered, or a retry could never work.
      font.catch(() => this.fonts.delete(id));
      this.fonts.set(id, font);
    }
    return font;
  }

  /** Makes an uploaded font available under its own id. */
  add({ id, data }: UploadedFont): void {
    if (!this.fonts.has(id)) this.fonts.set(id, Promise.resolve(openFont(id, fromBase64(data))));
  }

  private async open(id: string): Promise<LoadedFont> {
    const entry = fontById(id);
    if (!entry) throw new Error(`Unknown font: ${id}`);
    return openFont(id, await this.load(fontPath(entry)), entry.variations);
  }
}

export function openFont(id: string, bytes: Uint8Array, variations: Record<string, number> = {}): LoadedFont {
  const face = new hb.Face(new hb.Blob(bytes));
  const font = new hb.Font(face);
  const axes = Object.entries(variations).map(([tag, value]) => new hb.Variation(tag, value));
  if (axes.length > 0) font.setVariations(axes);
  const chars = new Set(face.collectUnicodes());
  const { ascender, descender, lineGap } = font.hExtents();
  const has = (char: string) => chars.has(char.codePointAt(0)!);
  return {
    id,
    hb: font,
    face,
    unitsPerEm: face.upem,
    lineHeight: ascender - descender + lineGap,
    // An accented letter can also be built from its parts.
    canDraw: (char) => has(char) || [...char.normalize('NFD')].every(has),
  };
}
