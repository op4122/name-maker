import type { CSSProperties } from 'react';
import { FONTS, fontPath, type FontEntry } from '../../core/fonts/catalog.ts';
import { fromBase64 } from '../../core/base64.ts';
import type { UploadedFont } from '../../core/fonts/own.ts';

/** What it takes to draw text on the page in a font. */
export type Shown = Pick<FontEntry, 'id' | 'name' | 'variations'>;

export const family = (f: { id: string }): string => `maker-${f.id}`;

/** Every font of the app, for the browser to load when one is first used. */
export const FACES = FONTS.map((f) => {
  const url = new URL(import.meta.env.BASE_URL + fontPath(f), document.baseURI).href;
  return `@font-face{font-family:"${family(f)}";src:url("${url}");font-display:swap}`;
}).join('');

/** Uploaded fonts are not on the site, so the browser gets them from memory, each once. */
const given = new Set<string>();
export function giveToBrowser(font: UploadedFont): void {
  if (given.has(font.id)) return;
  given.add(font.id);
  const face = new FontFace(family(font), fromBase64(font.data) as Uint8Array<ArrayBuffer>);
  document.fonts.add(face);
  // A browser may refuse a font that prints well. Its preview then uses a plain font.
  face.load().catch(() => {});
}

export function fontStyle(font: Shown): CSSProperties {
  const variations = Object.entries(font.variations ?? {}).map(([tag, v]) => `"${tag}" ${v}`).join(', ');
  return { fontFamily: `"${family(font)}"`, fontVariationSettings: variations || 'normal' };
}
