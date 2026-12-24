import type { NumberPlace, TextDirection } from '../design.ts';
import { isRtl, visualRuns } from './bidi.ts';

/** Invisible marks that give the text next to them a direction. */
const LRM = '\u200E';
const RLM = '\u200F';

const letters = (word: string): number => [...word.matchAll(/\p{L}/gu)].length;
/** 2027, ٢٠٢٧, 12/05/2027, and years or counts with a short ending such as 2027م or 1st. */
const isNumber = (word: string): boolean => /^\p{P}*\p{Nd}/u.test(word) && letters(word) <= 2;

/**
 * Moves the numbers in a line to the left, the middle or the right of the words around them.
 * Unicode's own order depends on which script comes before a number, which often surprises.
 */
export function arrange(line: string, direction: TextDirection, numbers: NumberPlace): string {
  if (numbers === 'auto') return line;
  const all = line.split(/\s+/u).filter(Boolean);
  const first = all.findIndex(isNumber);
  const last = all.findLastIndex(isNumber);
  if (first < 0) return line;
  // "12 / 2027" moves as one, but words between two numbers stay where they are.
  const together = all.slice(first, last + 1).every((w) => isNumber(w) || letters(w) === 0);
  const moving = together ? all.slice(first, last + 1) : all.filter(isNumber);
  const words = together ? [...all.slice(0, first), ...all.slice(last + 1)] : all.filter((w) => !isNumber(w));
  if (words.length === 0) return line;

  const rtl = isRtl(line, direction);
  const mark = rtl ? RLM : LRM;
  if (numbers === 'middle') {
    if (words.length === 1) return line;
    // Where the script changes if possible, so a phrase in one language stays whole.
    const gaps = words.slice(1).map((_, i) => i + 1);
    const changes = gaps.filter((g) => isRtl(words[g - 1]!, 'auto') !== isRtl(words[g]!, 'auto'));
    const offCentre = (g: number): number => Math.abs(g - words.length / 2);
    const at = (changes.length > 0 ? changes : gaps).reduce((best, g) => (offCentre(g) < offCentre(best) ? g : best));
    return [...words.slice(0, at), `${mark}${moving.join(' ')}${mark}`, ...words.slice(at)].join(' ');
  }
  const goesFirst = (numbers === 'left') !== rtl;
  return goesFirst ? `${moving.join(' ')}${mark} ${words.join(' ')}` : `${words.join(' ')} ${mark}${moving.join(' ')}`;
}

export interface WordOrder {
  direction: TextDirection;
  numbers: NumberPlace;
  /** The words of the line as a reader sees them, from left to right. */
  words: string[];
}

function seenOrder(line: string, direction: TextDirection, numbers: NumberPlace): string[] {
  const arranged = arrange(line, isRtl(line, direction) ? 'rtl' : 'ltr', numbers);
  const place: number[] = [];
  let next = 0;
  for (const run of visualRuns(arranged, isRtl(line, direction) ? 'rtl' : 'ltr')) {
    for (let i = 0; i < run.text.length; i++) place[run.start + (run.rtl ? run.text.length - 1 - i : i)] = next++;
  }
  return [...arranged.matchAll(/[^\s\u200E\u200F]+/gu)]
    .map((m) => ({ word: m[0], at: Math.min(...place.slice(m.index, m.index + m[0].length)) }))
    .sort((a, b) => a.at - b.at)
    .map((w) => w.word);
}

/** Longer lines are sentences, where moving words around makes no sense. */
const MOST_WORDS = 6;

function ordersOf(line: string): WordOrder[] {
  const words = line.split(/\s+/u);
  if (words.length < 2 || words.length > MOST_WORDS) return [];
  const options: Omit<WordOrder, 'words'>[] = [{ direction: 'auto', numbers: 'auto' }];
  const places: NumberPlace[] = words.some(isNumber) ? ['left', 'middle', 'right'] : ['auto'];
  for (const direction of ['ltr', 'rtl'] as const) for (const numbers of places) options.push({ direction, numbers });

  const found = new Map<string, WordOrder>();
  for (const o of options) {
    const seen = seenOrder(line, o.direction, o.numbers);
    const key = seen.join(' ');
    if (!found.has(key)) found.set(key, { ...o, words: seen });
  }
  return found.size > 1 ? [...found.values()] : [];
}

/**
 * Every different order the words of a text can be shown in, for the first line that has a
 * choice, and which of them is in use. The automatic order comes first. Null when there is
 * nothing to choose.
 */
export function wordOrders(text: string, direction: TextDirection, numbers: NumberPlace): { options: WordOrder[]; used: number } | null {
  for (const line of text.split('\n').map((l) => l.trim())) {
    const options = ordersOf(line);
    if (options.length === 0) continue;
    const now = seenOrder(line, direction, numbers).join(' ');
    return { options, used: options.findIndex((o) => o.words.join(' ') === now) };
  }
  return null;
}
