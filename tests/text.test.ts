import { describe, expect, it } from 'vitest';
import { newItem, type TextItem } from '../core/design.ts';
import { FONTS } from '../core/fonts/catalog.ts';
import { areaOf, boundsOf, intersect, offset } from '../core/geom/poly.ts';
import { visualRuns } from '../core/text/bidi.ts';
import { isMark, joinsNext } from '../core/text/joining.ts';
import { layoutItem, type ItemLayout } from '../core/text/layout.ts';
import { SAMPLE_TEXTS } from './samples.ts';
import { store } from './helpers.ts';

const ARABIC = FONTS.filter((f) => f.script === 'arabic');
const lay = (text: string, extra: Partial<TextItem> = {}): Promise<ItemLayout> =>
  layoutItem({ ...newItem('a'), text, ...extra }, store);
/** The characters of each glyph from left to right, as seen by a reader. */
const seen = (l: ItemLayout) => l.glyphs.map((g) => g.chars).filter((c) => c.trim() !== '');

describe('order of mixed text', () => {
  const words = (line: string, dir: 'auto' | 'rtl' | 'ltr') => visualRuns(line, dir).map((r) => r.text.trim()).filter(Boolean);

  it('follows the Unicode rules that phones and browsers use', () => {
    expect(words('Ahmed أحمد', 'auto')).toEqual(['Ahmed', 'أحمد']);
    expect(words('أحمد Ahmed', 'auto')).toEqual(['Ahmed', 'أحمد']);
    // A number that follows Arabic belongs to it, so it sits to the left of it.
    expect(words(SAMPLE_TEXTS.mixed, 'auto')).toEqual(['Ahmed', '2027', 'أحمد']);
    expect(words(SAMPLE_TEXTS.mixed, 'rtl')).toEqual(['2027', 'أحمد', 'Ahmed']);
  });

  it('lets an invisible mark or a chosen order move the number', () => {
    expect(words('Ahmed أحمد \u200E2027', 'auto').map((w) => w.replaceAll('\u200E', ''))).toEqual(['Ahmed', 'أحمد', '2027']);
  });

  it('keeps numbers readable inside Arabic', async () => {
    expect(seen(await lay('عام 2027 جديد')).join('')).toContain('2027');
    expect(seen(await lay('عام ٢٠٢٧ جديد')).join('')).toContain('٢٠٢٧');
  });

  it('turns brackets around in Arabic', async () => {
    const open = await lay('(أحمد)');
    const xs = open.glyphs.map((g) => g.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    // The bracket on the left must be the one that opens towards the word: "(".
    const latin = await lay('(');
    expect(open.glyphs[0]!.glyphId).toBe(latin.glyphs[0]!.glyphId);
  });

  it('puts Arabic letters from right to left', async () => {
    expect(seen(await lay('منصور'))).toEqual(['ر', 'و', 'ص', 'ن', 'م']);
    expect(seen(await lay('Ahmed'))).toEqual(['A', 'h', 'm', 'e', 'd']);
  });
});

describe('Arabic letters join correctly', () => {
  it('knows which letters join the next one', () => {
    const joins = (s: string) => [...s].slice(0, -1).map((c, i) => joinsNext(c, [...s][i + 1]!));
    expect(joins('منصور')).toEqual([true, true, true, false]);
    expect(joins('أحلام')).toEqual([false, true, true, false]);
    expect(joinsNext('ء', 'م')).toBe(false);
    expect(joinsNext('ل', 'ة')).toBe(true);
  });

  it.each(ARABIC)('$name joins م ن ص و and leaves ر apart', async (f) => {
    const l = await lay('منصور', { fontId: f.id });
    const at = (i: number) => l.glyphs.filter((g) => g.start === i);
    const touching = (i: number, j: number) => areaOf(intersect(at(i).flatMap((g) => g.paths), at(j).flatMap((g) => g.paths))) > 0;
    expect(l.missing).toEqual([]);
    for (const i of [0, 1, 2]) expect(touching(i, i + 1), `${i} touches ${i + 1}`).toBe(true);
    // The shapes used in the word are not the stand-alone letters.
    for (const [i, c] of [...'منص'].entries()) {
      const alone = await lay(c, { fontId: f.id });
      expect(at(i).map((g) => g.glyphId)).not.toEqual(alone.glyphs.map((g) => g.glyphId));
    }
  });

  it('draws lam-alef as one joined shape', async () => {
    const l = await lay('أحلام');
    const lam = l.glyphs.filter((g) => g.start === 2).flatMap((g) => g.paths);
    const alef = l.glyphs.filter((g) => g.start === 3).flatMap((g) => g.paths);
    expect(alef.length === 0 || areaOf(intersect(lam, alef)) > 0).toBe(true);
  });

  it('keeps joined letters joined when letters are spaced out', async () => {
    const tight = await lay('منصور');
    const wide = await lay('منصور', { letterSpacing: 8 });
    const x = (l: ItemLayout, i: number) => l.glyphs.find((g) => g.start === i)!.x;
    expect(x(wide, 0) - x(wide, 3)).toBeCloseTo(x(tight, 0) - x(tight, 3), 5);
    expect(x(wide, 3) - x(wide, 4)).toBeCloseTo(x(tight, 3) - x(tight, 4) + 8, 5);
  });

  it('spaces English letters evenly', async () => {
    const a = await lay('Ahmed', { fontId: 'poppins' });
    const b = await lay('Ahmed', { fontId: 'poppins', letterSpacing: 3 });
    expect(b.glyphs[4]!.x - b.glyphs[0]!.x).toBeCloseTo(a.glyphs[4]!.x - a.glyphs[0]!.x + 12, 5);
  });
});

describe('tashkeel', () => {
  it.each(ARABIC)('$name places each mark by its own letter', async (f) => {
    const text = SAMPLE_TEXTS.tashkeel;
    const l = await lay(text, { fontId: f.id, fallbackFontId: 'amiri' });
    expect(l.missing).toEqual([]);
    const plain = await lay(text.replace(/\p{Mn}/gu, ''), { fontId: f.id, fallbackFontId: 'amiri' });
    const box = boundsOf(l.paths)!;
    const base = boundsOf(plain.paths)!;
    // Marks add height, and never drift off the ends of the word.
    expect(box.maxY - box.minY).toBeGreaterThan(base.maxY - base.minY);
    expect(box.maxX - box.minX).toBeLessThan((base.maxX - base.minX) * 1.3);
  });

  it.each(ARABIC)('$name keeps joined letters touching under every mark', async (f) => {
    for (const word of ['مُحَمَّدٌ', 'كَرِيمٌ', 'حُبٌّ', 'اللَّهُ', 'سَنَةٌ']) {
      const l = await lay(word, { fontId: f.id, fallbackFontId: 'amiri' });
      const letters = [...word].map((c, i) => ({ c, i })).filter(({ c }) => !isMark(c));
      const shape = (i: number) => l.glyphs.filter((g) => !g.isMark && g.start === i).flatMap((g) => g.paths);
      letters.slice(0, -1).forEach(({ c, i }, n) => {
        const next = letters[n + 1]!;
        // A ligature draws both letters at once, so one of the two has no shape of its own.
        if (!joinsNext(c, next.c) || shape(i).length === 0 || shape(next.i).length === 0) return;
        expect(areaOf(intersect(offset(shape(i), 0.01), shape(next.i))), `${word}: ${c} and ${next.c}`).toBeGreaterThan(0);
      });
    }
  });

  it.each(['lemonada', 'changa'])('%s puts shadda with fatha over its letter, not beside it', async (fontId) => {
    const l = await lay('مُحَمَّدٌ', { fontId });
    const mark = boundsOf(l.glyphs.find((g) => g.isMark && g.chars.includes('\u0651'))!.paths)!;
    const meem = boundsOf(l.glyphs.find((g) => g.start === 4)!.paths)!;
    expect(l.glyphs.find((g) => g.start === 4)!.chars).toBe('م');
    expect((mark.minX + mark.maxX) / 2).toBeGreaterThan(meem.minX);
    expect((mark.minX + mark.maxX) / 2).toBeLessThan(meem.maxX);
    expect(mark.minY).toBeGreaterThan(meem.maxY);
    // Over the tall lam of اللَّهُ it has to move up as well.
    const allah = await lay('اللَّهُ', { fontId });
    const own = (i: number) => allah.glyphs.filter((g) => g.start === i).flatMap((g) => g.paths);
    expect(areaOf(intersect(own(3), own(2)))).toBe(0);
  });

  it('puts damma above and kasra below', async () => {
    const mid = (l: ItemLayout) => l.glyphs.filter((g) => g.isMark).map((g) => boundsOf(g.paths)!)[0]!;
    const letter = (l: ItemLayout) => boundsOf(l.glyphs.filter((g) => !g.isMark).flatMap((g) => g.paths))!;
    const damma = await lay('مُ', { fontId: 'amiri' });
    const kasra = await lay('مِ', { fontId: 'amiri' });
    expect(mid(damma).minY).toBeGreaterThan((letter(damma).minY + letter(damma).maxY) / 2);
    expect(mid(kasra).maxY).toBeLessThan((letter(kasra).minY + letter(kasra).maxY) / 2);
  });
});

describe('characters a font does not have', () => {
  it('reports them and leaves them out', async () => {
    const l = await lay('Ahmed أحمد', { fontId: 'pacifico' });
    expect(l.missing).toEqual(['أ', 'ح', 'م', 'د']);
    expect(seen(l).join('')).toBe('Ahmed');
  });

  it('draws the whole word in the fallback font, so its letters still join', async () => {
    const l = await lay('Ahmed أحمد', { fontId: 'pacifico', fallbackFontId: 'amiri' });
    expect(l.missing).toEqual([]);
    expect(new Set(l.glyphs.filter((g) => /\p{Script=Arabic}/u.test(g.chars)).map((g) => g.fontId))).toEqual(new Set(['amiri']));
    expect(new Set(l.glyphs.filter((g) => /[a-z]/i.test(g.chars)).map((g) => g.fontId))).toEqual(new Set(['pacifico']));
  });

  it('names an emoji once, and draws nothing for it', async () => {
    const l = await lay('Ali ❤️👨‍👩‍👧❤️', { fontId: 'poppins' });
    expect(l.missing).toEqual(['❤️', '👨‍👩‍👧']);
    expect(seen(l).join('')).toBe('Ali');
  });

  it('names only the mark when the letter under it is fine', async () => {
    const l = await lay('مُ\u08F0', { fontId: 'lalezar' });
    expect(l.missing).toEqual(['\u08F0']);
    expect(seen(l)).toContain('م');
  });

  it('never reports invisible characters', async () => {
    const l = await lay('\u200Fمنصور\u200F \u200Eم\u200Dن\u200C\u00A0\t', { fontId: 'rakkas' });
    expect(l.missing).toEqual([]);
  });
});

describe('layout', () => {
  it('centres the drawing on 0,0', async () => {
    const b = boundsOf((await lay('منصور')).paths)!;
    expect(b.minX + b.maxX).toBeCloseTo(0, 2);
    expect(b.minY + b.maxY).toBeCloseTo(0, 2);
  });

  it('stacks lines downwards and lines them up as asked', async () => {
    const edge = async (align: TextItem['align'], text: string) => {
      const l = await lay(text, { align });
      const box = (n: number) => boundsOf(l.glyphs.filter((g) => g.line === n).flatMap((g) => g.paths))!;
      return [box(0), box(1)] as const;
    };
    const [a, b] = await edge('start', 'Ahmed\nAl');
    expect(b.maxY).toBeLessThan(a.minY + 1);
    expect(b.minX).toBeCloseTo(a.minX, 2);
    const [c, d] = await edge('start', 'أحلام\nمن');
    expect(d.maxX).toBeCloseTo(c.maxX, 2);
    const [e, f] = await edge('center', 'أحلام\nمن');
    expect(f.minX + f.maxX).toBeCloseTo(e.minX + e.maxX, 2);
  });

  it('grows in proportion to size', async () => {
    const w = async (size: number) => {
      const b = boundsOf((await lay('منصور', { size })).paths)!;
      return b.maxX - b.minX;
    };
    expect((await w(80)) / (await w(40))).toBeCloseTo(2, 2);
  });

  it.each(['', '   ', '\n\n', ' \n \t'])('treats %j as empty', async (text) => {
    const l = await lay(text);
    expect(l.paths).toEqual([]);
    expect(l.missing).toEqual([]);
  });
});
