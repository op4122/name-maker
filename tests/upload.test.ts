import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildDesign } from '../core/build.ts';
import { keepUsedFonts, newDesign, newItem, parseDesign, serializeDesign, type Design } from '../core/design.ts';
import { FontStore } from '../core/fonts/store.ts';
import { MAX_FONT_BYTES, readUpload, UploadError, type UploadedFont } from '../core/fonts/upload.ts';
import { decodeLink, encodeLink, linkProblem } from '../core/share.ts';
import { loadManifold, type ManifoldLib } from '../core/solid/manifold.ts';
import { store } from './helpers.ts';

let lib: ManifoldLib;
beforeAll(async () => {
  lib = await loadManifold();
});
const file = (path: string): Uint8Array => new Uint8Array(readFileSync(new URL(path, import.meta.url)));
const OTF = file('./fixtures/own.otf');
const TTF = file('../public/fonts/lalezar/Lalezar-Regular.ttf');
const using = (font: UploadedFont, text: string): Design => ({ ...newDesign(), fonts: [font], items: [{ ...newItem('a'), text, fontId: font.id }] });
const codeOf = (run: () => unknown): string => {
  try {
    run();
  } catch (e) {
    if (e instanceof UploadError) return e.code;
    throw e;
  }
  return 'accepted';
};
const bytes = (text: string, length = 200): Uint8Array => {
  const b = new Uint8Array(length);
  b.set(new TextEncoder().encode(text));
  return b;
};

describe('font upload', () => {
  it('reads TTF and OTF files, and names them after the file', () => {
    expect(readUpload('My Font.otf', OTF)).toMatchObject({ name: 'My Font' });
    expect(readUpload('خط أحمد.TTF', TTF)).toMatchObject({ name: 'خط أحمد' });
  });

  it('gives the same file the same id, and another file another', () => {
    expect(readUpload('a.otf', OTF).id).toBe(readUpload('b.otf', OTF).id);
    expect(readUpload('a.otf', OTF).id).not.toBe(readUpload('a.ttf', TTF).id);
  });

  it('explains what it refuses', () => {
    expect(codeOf(() => readUpload('a.woff2', bytes('wOF2')))).toBe('web-font');
    expect(codeOf(() => readUpload('a.ttf', bytes('wOFF')))).toBe('web-font');
    expect(codeOf(() => readUpload('a.ttc', bytes('ttcf')))).toBe('collection');
    expect(codeOf(() => readUpload('a.ttf', bytes('hello')))).toBe('not-a-font');
    expect(codeOf(() => readUpload('a.ttf', new Uint8Array(0)))).toBe('not-a-font');
    expect(codeOf(() => readUpload('a.ttf', TTF.slice(0, 900)))).toBe('not-a-font');
    expect(codeOf(() => readUpload('a.ttf', bytes('OTTO')))).toBe('not-a-font');
    expect(codeOf(() => readUpload('a.ttf', new Uint8Array(MAX_FONT_BYTES + 1)))).toBe('too-big');
  });
});

describe('a design with an uploaded font', () => {
  it('builds a closed solid from OTF outlines', async () => {
    const r = await buildDesign(using(readUpload('own.otf', OTF), 'AB'), { store, manifold: lib });
    expect(r.exportable).toBe(true);
    expect(r.warnings).toEqual([]);
    // Two plain boxes, 500 x 700 and 300 x 500 units at 40 mm, on a backing.
    const letters = r.parts.find((p) => p.name === 'AB')!;
    const xs = letters.mesh.positions.filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(36, 1);
  });

  it('opens on a device that never had the font', async () => {
    const design = using(readUpload('لاله.ttf', TTF), 'منصور');
    const reopened = parseDesign(serializeDesign(design));
    expect(reopened).toEqual(design);
    const elsewhere = new FontStore(() => Promise.reject(new Error('offline')));
    const there = await buildDesign(reopened, { store: elsewhere, manifold: lib });
    const here = await buildDesign({ ...design, fonts: [], items: [{ ...design.items[0]!, fontId: 'lalezar' }] }, { store, manifold: lib });
    expect(there.volume).toBeCloseTo(here.volume, 3);
  });

  it('warns about letters the font does not have, and offers a font that has them', async () => {
    const r = await buildDesign(using(readUpload('own.otf', OTF), 'AB منصور'), { store, manifold: lib });
    const missing = r.warnings.find((w) => w.kind === 'missing')!;
    expect(missing.chars).toContain('م');
    expect(missing.fixes[0]).toMatchObject({ type: 'fallback' });
  });

  it('keeps only the fonts in use', () => {
    const [a, b] = [readUpload('a.otf', OTF), readUpload('b.ttf', TTF)];
    const design = { ...using(a, 'A'), fonts: [a, b] };
    expect(keepUsedFonts(design).fonts).toEqual([a]);
    expect(parseDesign(serializeDesign(design)).fonts).toEqual([a]);
    const plain = newDesign();
    expect(keepUsedFonts(plain)).toBe(plain);
  });

  it('drops a font that was tampered with, and falls back to a built-in one', () => {
    const a = readUpload('a.otf', OTF);
    const bad = { ...using(a, 'A'), fonts: [{ ...a, data: a.data.slice(0, -8) + 'AAAAAAAA' }] };
    const opened = parseDesign(JSON.stringify(bad));
    expect(opened.fonts).toEqual([]);
    expect(opened.items[0]!.fontId).toBe('cairo');
  });

  it('is not sent as a link, because a link cannot carry a font', () => {
    const design = using(readUpload('a.ttf', TTF), 'منصور');
    expect(linkProblem(design)).toBe('own-font');
    expect(linkProblem({ ...design, fonts: [], items: [] })).toBeNull();
    // Even if one were made, it stays short and opens in a built-in font.
    const link = encodeLink(design);
    expect(link.length).toBeLessThan(500);
    expect(decodeLink(link).items[0]!.fontId).toBe('cairo');
  });
});
