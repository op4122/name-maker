import * as hb from 'harfbuzzjs';
import type { TextItem } from '../design.ts';
import type { FontStore, LoadedFont } from '../fonts/store.ts';
import { boundsOf, clean, transform, type Polygons } from '../geom/poly.ts';
import { isRtl, visualRuns, type Run } from './bidi.ts';
import { isMark, joinsNext } from './joining.ts';
import { arrange } from './order.ts';
import { glyphOutline } from './outline.ts';

export interface PlacedGlyph {
  fontId: string;
  glyphId: number;
  /** The characters this glyph stands for. */
  chars: string;
  /** Index in its line of the first of those characters. */
  start: number;
  line: number;
  isMark: boolean;
  /** Where its origin sits, in mm. */
  x: number;
  y: number;
  paths: Polygons;
}

/** One letter of an item, without its vowel marks. Two letters that a font draws as one count as one. */
export interface Letter {
  text: string;
  /** Around the same 0,0 as the whole item. */
  paths: Polygons;
}

export interface ItemLayout {
  /** From left to right within each line. */
  glyphs: PlacedGlyph[];
  /** In reading order. */
  letters: Letter[];
  /** The whole item as one merged outline, centred on 0,0. */
  paths: Polygons;
  /** Characters that no chosen font can draw. They are left out of `paths`. */
  missing: string[];
}

/** Characters that never draw anything, so no font can be "missing" them. */
const INVISIBLE = /^[\s\p{Cc}\p{Cf}\p{Zs}\uFE00-\uFE0F\u034F\u115F\u1160\u3164]$/u;
const graphemes = new Intl.Segmenter('ar', { granularity: 'grapheme' });

const drawable = (font: LoadedFont, text: string): boolean =>
  [...text].every((c) => INVISIBLE.test(c) || font.canDraw(c));

interface Piece {
  font: LoadedFont;
  start: number;
  length: number;
}

/** Chooses a font for each word of a run. A word stays in one font whenever one font can draw it. */
function chooseFonts(run: Run, main: LoadedFont, fallback: LoadedFont | null): Piece[] {
  const pieces: Piece[] = [];
  const add = (font: LoadedFont, start: number, length: number): void => {
    const last = pieces.at(-1);
    if (last && last.font === font) last.length += length;
    else pieces.push({ font, start, length });
  };
  for (const { 0: word, index } of run.text.matchAll(/\s+|\S+/gu)) {
    const start = run.start + index;
    if (drawable(main, word) || !fallback) add(main, start, word.length);
    else if (drawable(fallback, word)) add(fallback, start, word.length);
    else {
      let at = start;
      for (const { segment } of graphemes.segment(word)) {
        add(!drawable(main, segment) && drawable(fallback, segment) ? fallback : main, at, segment.length);
        at += segment.length;
      }
    }
  }
  return run.rtl ? pieces.reverse() : pieces;
}

const NO_LIGATURES = ['liga', 'clig'].map((tag) => new hb.Feature(tag, 0));

/** Lays out one item: order, joins, marks, spacing and lines. */
export async function layoutItem(item: TextItem, store: FontStore): Promise<ItemLayout> {
  const main = await store.get(item.fontId);
  const fallback = item.fallbackFontId ? await store.get(item.fallbackFontId) : null;
  const lines = item.text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .map((l) => ({ text: arrange(l, item.direction, item.numbers), direction: isRtl(l, item.direction) ? ('rtl' as const) : ('ltr' as const) }));
  const rtlItem = isRtl(item.text, item.direction);
  const lineStep = (main.lineHeight / main.unitsPerEm) * item.size * item.lineSpacing;

  const glyphs: PlacedGlyph[] = [];
  const missing = new Set<string>();
  const outlines = new Map<string, Polygons>();

  lines.forEach(({ text: line, direction }, lineIndex) => {
    const y = -lineIndex * lineStep;
    let pen = 0;
    const inLine: PlacedGlyph[] = [];
    const undrawn = new Set<number>();

    for (const run of visualRuns(line, direction)) {
      for (const piece of chooseFonts(run, main, fallback)) {
        const { font } = piece;
        const scale = item.size / font.unitsPerEm;
        const buffer = new hb.Buffer();
        // The rest of the line is passed as context, so letters at a font change still join.
        buffer.addText(line, piece.start, piece.length);
        buffer.setDirection(run.rtl ? hb.Direction.RTL : hb.Direction.LTR);
        buffer.setScript(run.script);
        buffer.setLanguage(run.script === 'Arab' ? 'ar' : 'en');
        buffer.setFlags(hb.BufferFlag.DO_NOT_INSERT_DOTTED_CIRCLE);
        // Marks keep an index of their own, so they can be told apart from their letter.
        buffer.setClusterLevel(hb.ClusterLevel.MONOTONE_CHARACTERS);
        hb.shape(font.hb, buffer, item.letterSpacing === 0 ? [] : NO_LIGATURES);
        const shaped = buffer.getGlyphInfosAndPositions();

        // Where each cluster ends, in reading order.
        const starts = [...new Set(shaped.map((g) => g.cluster))].sort((a, b) => a - b);
        const endOf = new Map(starts.map((s, i) => [s, starts[i + 1] ?? piece.start + piece.length]));

        const from = inLine.length;
        const astray: PlacedGlyph[] = [];
        shaped.forEach((g, i) => {
          const chars = line.slice(g.cluster, endOf.get(g.cluster));
          const mark = [...chars].every(isMark);
          if (g.codepoint === 0) {
            // The font has no drawing for this. Leave it out rather than print a box.
            for (const { 0: c, index } of chars.matchAll(/./gsu)) if (!drawable(font, c)) undrawn.add(g.cluster + index);
          } else {
            const key = `${font.id}:${g.codepoint}`;
            let shape = outlines.get(key);
            if (!shape) outlines.set(key, (shape = glyphOutline(font, g.codepoint, scale)));
            const x = pen + (g.xOffset ?? 0) * scale;
            const gy = y + (g.yOffset ?? 0) * scale;
            // Spaces and invisible marks move the pen but have nothing to draw.
            if (shape.length > 0) {
              const placed: PlacedGlyph = {
                fontId: font.id,
                glyphId: g.codepoint,
                chars,
                start: g.cluster,
                line: lineIndex,
                isMark: mark,
                x,
                y: gy,
                paths: transform(shape, x, gy),
              };
              inLine.push(placed);
              if (mark && g.xAdvance !== 0) astray.push(placed);
            }
            // Some fonts give a mark a width of its own, which would split the word under it.
            if (!mark) pen += (g.xAdvance ?? 0) * scale;
          }
          const next = shaped[i + 1];
          if (item.letterSpacing !== 0 && next && next.cluster !== g.cluster) {
            const after = Math.max(g.cluster, next.cluster);
            const nextLetter = String.fromCodePoint(line.codePointAt(after)!);
            const lastLetter = [...line.slice(0, after)].findLast((c) => !isMark(c)) ?? '';
            if (!isMark(nextLetter) && !joinsNext(lastLetter, nextLetter)) pen += item.letterSpacing;
          }
        });
        // Those marks also have no anchor, so centre each over the letter it belongs to.
        for (const m of astray) {
          const letter = inLine.slice(from).filter((g) => !g.isMark && g.start < m.start).sort((a, b) => b.start - a.start)[0];
          const over = letter && boundsOf(letter.paths);
          const own = boundsOf(m.paths);
          if (!over || !own) continue;
          const dx = (over.minX + over.maxX - own.minX - own.maxX) / 2;
          const gap = item.size * 0.04;
          const above = own.minY + own.maxY > over.minY + over.maxY;
          const dy = above ? Math.max(0, over.maxY + gap - own.minY) : Math.min(0, over.minY - gap - own.maxY);
          m.x += dx;
          m.y += dy;
          m.paths = transform(m.paths, dx, dy);
        }
      }
    }

    for (const { segment, index } of graphemes.segment(line)) {
      const lost = [...segment.matchAll(/./gsu)].filter((c) => undrawn.has(index + c.index)).map((c) => c[0]);
      if (lost.length === 0) continue;
      // An emoji can be several characters long, but to a person it is one.
      if (/[\p{L}\p{Mn}]/u.test(segment.replace(/\uFE0F/g, ''))) lost.forEach((c) => missing.add(c));
      else missing.add(segment);
    }

    // Line up the ink, not the invisible side margins of the letters.
    const box = boundsOf(inLine.flatMap((g) => g.paths));
    if (box) {
      const atRight = (item.align === 'end') !== rtlItem;
      const shift = item.align === 'center' ? -(box.minX + box.maxX) / 2 : atRight ? -box.maxX : -box.minX;
      for (const g of inLine) {
        g.x += shift;
        g.paths = transform(g.paths, shift, 0);
      }
    }
    glyphs.push(...inLine);
  });

  const merged = clean(glyphs.flatMap((g) => g.paths));
  const box = boundsOf(merged);
  const centre = (paths: Polygons): Polygons => (box ? transform(paths, -(box.minX + box.maxX) / 2, -(box.minY + box.maxY) / 2) : []);
  return { glyphs, letters: lettersOf(glyphs, centre), paths: centre(merged), missing: [...missing] };
}

function lettersOf(glyphs: PlacedGlyph[], centre: (paths: Polygons) => Polygons): Letter[] {
  const groups = new Map<string, PlacedGlyph[]>();
  const drawn = glyphs.filter((g) => !g.isMark).sort((a, b) => a.line - b.line || a.start - b.start);
  for (const g of drawn) {
    const key = `${g.line}:${g.start}`;
    groups.set(key, [...(groups.get(key) ?? []), g]);
  }
  return [...groups.values()].map((group) => ({
    text: [...group[0]!.chars].filter((c) => !isMark(c)).join(''),
    paths: centre(group.flatMap((g) => g.paths)),
  }));
}
