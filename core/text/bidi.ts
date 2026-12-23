import bidiFactory from 'bidi-js';
import type { TextDirection } from '../design.ts';

const bidi = bidiFactory();

/** A stretch of one line with a single direction and script. */
export interface Run {
  text: string;
  /** Index of its first character in the line. */
  start: number;
  rtl: boolean;
  script: 'Arab' | 'Latn';
}

/** True if the text as a whole reads from right to left. */
export function isRtl(text: string, direction: TextDirection): boolean {
  if (direction !== 'auto') return direction === 'rtl';
  // The first letter with a direction of its own decides, as in every browser.
  for (const c of text) {
    const type = bidi.getBidiCharTypeName(c);
    if (type === 'L') return false;
    if (type === 'R' || type === 'AL') return true;
  }
  return false;
}

const ARABIC = /\p{Script=Arabic}|[\u0660-\u0669\u0610-\u061A\u064B-\u065F\u0670]/u;
const OTHER_LETTER = /\p{L}/u;

/** Splits a line into runs, listed in the order they appear from left to right. */
export function visualRuns(line: string, direction: TextDirection): Run[] {
  if (line === '') return [];
  const rtlLine = isRtl(line, direction);
  const { levels } = bidi.getEmbeddingLevels(line, rtlLine ? 'rtl' : 'ltr');

  // Neutral characters take the script of the letters before them.
  const runs: (Run & { level: number })[] = [];
  let current: (Run & { level: number }) | null = null;
  let known = false;
  for (let i = 0; i < line.length; ) {
    const char = String.fromCodePoint(line.codePointAt(i)!);
    const script = ARABIC.test(char) ? 'Arab' : OTHER_LETTER.test(char) ? 'Latn' : null;
    const level = levels[i]!;
    if (current && current.level === level && (script === null || !known || script === current.script)) {
      if (script) {
        current.script = script;
        known = true;
      }
      current.text += char;
    } else {
      current = { text: char, start: i, level, rtl: (level & 1) === 1, script: script ?? 'Latn' };
      known = script !== null;
      runs.push(current);
    }
    i += char.length;
  }

  // Rule L2: from the highest level down, reverse every stretch at that level or above.
  const highest = Math.max(...runs.map((r) => r.level));
  for (let level = highest; level > 0; level--) {
    for (let i = 0; i < runs.length; i++) {
      if (runs[i]!.level < level) continue;
      let j = i;
      while (j + 1 < runs.length && runs[j + 1]!.level >= level) j++;
      runs.splice(i, j - i + 1, ...runs.slice(i, j + 1).reverse());
      i = j;
    }
  }
  return runs.map(({ text, start, rtl, script }) => ({ text, start, rtl, script }));
}
