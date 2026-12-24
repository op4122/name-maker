import { describe, expect, it } from 'vitest';
import { STARTS } from '../core/products/start.ts';
import { ar } from '../ui/words/ar.ts';
import { en, type About, type Words } from '../ui/words/en.ts';

const KINDS = ['loose', 'missing', 'thin', 'gap', 'same-height', 'covered', 'tips', 'too-big'] as const;
const about = (kind: (typeof KINDS)[number], count = 3): About => ({ warning: { kind, count, chars: ['ژ'], level: 'warning', fixes: [], itemId: 'a' } as unknown as About['warning'], font: null, text: '' });

/** Every plain text in a language, with where it stands. */
function texts(w: object, path = ''): [string, string][] {
  return Object.entries(w).flatMap(([key, value]): [string, string][] =>
    typeof value === 'string' ? [[`${path}${key}`, value]] : typeof value === 'object' && value !== null ? texts(value, `${path}${key}.`) : [],
  );
}

describe('words', () => {
  it.each([['English', en], ['Arabic', ar]] as [string, Words][])('%s has a text for everything', (_, w) => {
    for (const [where, text] of texts(w)) expect(text.trim(), where).not.toBe('');
    expect(w.color.names).toHaveLength(12);
    expect(new Set(w.color.names).size).toBe(12);
    expect(new Set(STARTS.map((s) => w.products[s])).size).toBe(STARTS.length);
    for (const kind of KINDS) for (const text of Object.values(w.warning(about(kind)))) expect(text).not.toMatch(/undefined|null|NaN|^$/);
  });

  it('Arabic uses Arabic letters, except for file types and product names', () => {
    const latin = /3MF|STL|PNG|TTF|OTF|MB|AMS|Bambu Studio|Bambu Lab X2D|Prime tower/g;
    for (const [where, text] of texts(ar)) expect(text.replace(latin, ''), where).not.toMatch(/[A-Za-z]/);
  });

  it('Arabic counts one, two, a few and many the way the language does', () => {
    const pieces = (n: number): string => ar.warning(about('loose', n)).title;
    expect([1, 2, 3, 10, 11, 99, 100].map(pieces)).toEqual(['قطعة منفصلة واحدة', 'قطعتان منفصلتان', '3 قطع منفصلة', '10 قطع منفصلة', '11 قطعة منفصلة', '99 قطعة منفصلة', '100 قطعة منفصلة']);
    expect([1, 2].map((n) => en.warning(about('loose', n)).title)).toEqual(['1 separate piece', '2 separate pieces']);
  });
});
