import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FONTS, fontPath } from '../core/fonts/catalog.ts';
import { covers, suggestFallback } from '../core/fonts/coverage.ts';

const read = (path: string) => readFileSync(new URL(`../public/${path}`, import.meta.url));
const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0)!);

describe('fonts', () => {
  it('has at least 15 fonts for each script and every requested style', () => {
    expect(FONTS.filter((f) => f.script === 'arabic').length).toBeGreaterThanOrEqual(15);
    expect(FONTS.filter((f) => f.script === 'latin').length).toBeGreaterThanOrEqual(15);
    const arabic = new Set(FONTS.filter((f) => f.script === 'arabic').map((f) => f.style));
    const latin = new Set(FONTS.filter((f) => f.script === 'latin').map((f) => f.style));
    for (const s of ['naskh', 'ruqaa', 'kufi', 'display'] as const) expect(arabic).toContain(s);
    for (const s of ['serif', 'sans', 'script', 'display'] as const) expect(latin).toContain(s);
  });

  it('has unique ids', () => {
    expect(new Set(FONTS.map((f) => f.id)).size).toBe(FONTS.length);
  });

  it.each(FONTS)('$name is a full font file with its open licence', (f) => {
    const bytes = read(fontPath(f));
    expect([0x00010000, 0x4f54544f, 0x74727565]).toContain(bytes.readUInt32BE(0));
    expect(read(`fonts/${f.id}/OFL.txt`).toString('utf8')).toMatch(/SIL Open Font License/i);
  });

  it.each(FONTS.filter((f) => f.script === 'arabic'))('$name can draw the Arabic test names', (f) => {
    for (const cp of codePoints('منصورأحلام')) expect(covers(f.id, cp)).toBe(true);
  });

  it.each(FONTS.filter((f) => f.script === 'latin'))('$name can draw the English test text', (f) => {
    for (const cp of codePoints('Ahmed 2027')) expect(covers(f.id, cp)).toBe(true);
  });

  it('suggests a stand-in that has the missing characters, or nothing', () => {
    const arabic = codePoints('أحمد');
    const id = suggestFallback('pacifico', arabic);
    expect(id).not.toBeNull();
    for (const cp of arabic) expect(covers(id!, cp)).toBe(true);
    expect(suggestFallback('amiri', [0x1f642])).toBeNull();
  });
});
