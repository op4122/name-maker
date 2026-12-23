import data from './coverage.json' with { type: 'json' };
import { FONTS, fontById } from './catalog.ts';

const COVERAGE = data as unknown as Record<string, [number, number][]>;

/** True if a built-in font has its own drawing for this character. */
export function covers(fontId: string, codePoint: number): boolean {
  const ranges = COVERAGE[fontId];
  if (!ranges) return false;
  return ranges.some(([from, to]) => codePoint >= from && codePoint <= to);
}

/**
 * The built-in font that can stand in for `fontId`, or null when no single font
 * has every character. A font of the same style comes first, then the same script.
 */
export function suggestFallback(fontId: string, codePoints: number[]): string | null {
  const wanted = fontById(fontId);
  const rank = (id: string): number => {
    const f = fontById(id);
    if (!f || !wanted) return 0;
    return (f.style === wanted.style ? 2 : 0) + (f.script === wanted.script ? 1 : 0);
  };
  const candidates = FONTS.filter((f) => f.id !== fontId && codePoints.every((cp) => covers(f.id, cp)));
  candidates.sort((a, b) => rank(b.id) - rank(a.id));
  return candidates[0]?.id ?? null;
}
