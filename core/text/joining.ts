/** Joining behaviour of Arabic letters, from Unicode's ArabicShaping data. */

/** Letters that join the letter before them but never the one after. */
const RIGHT_ONLY =
  /[\u0622-\u0625\u0627\u0629\u062F-\u0632\u0648\u0671-\u0673\u0675-\u0677\u0688-\u0699\u06C0\u06C3-\u06CB\u06CD\u06CF\u06D2\u06D3\u06D5\u06EE\u06EF\u0759-\u075B\u076B\u076C\u0771\u0773\u0774\u0778\u0779\u08AA-\u08AC\u08AE\u08B1\u08B2\u08B9]/;
/** Letters that join nothing. */
const NONE = /[\u0621\u0674\u08AD]/;
/** Tatweel and the zero-width joiner join on both sides. */
const CAUSES_JOIN = /[\u0640\u200D]/;
const ARABIC_LETTER = /\p{Script=Arabic}/u;
const LETTER = /\p{L}/u;

/** Marks sit on a letter and do not affect joining. */
export const isMark = (char: string): boolean => /^\p{Mn}$/u.test(char);

const joinsAfter = (c: string): boolean =>
  CAUSES_JOIN.test(c) || (ARABIC_LETTER.test(c) && LETTER.test(c) && !NONE.test(c) && !RIGHT_ONLY.test(c));
const joinsBefore = (c: string): boolean =>
  CAUSES_JOIN.test(c) || (ARABIC_LETTER.test(c) && LETTER.test(c) && !NONE.test(c));

/** True if `char` connects to `next`, the letter that follows it in reading order. */
export function joinsNext(char: string, next: string): boolean {
  return joinsAfter(char) && joinsBefore(next);
}
