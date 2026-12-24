import { describe, expect, it } from 'vitest';
import { readNumber, stepped } from '../ui/maker/number.ts';

describe('number fields', () => {
  it('read English, Arabic and Persian digits', () => {
    expect(['25', '٢٥', '۲۵', ' 25 ', '2.5', '٢٫٥', '2,5', '.5', '4.'].map(readNumber)).toEqual([25, 25, 25, 25, 2.5, 2.5, 2.5, 0.5, 4]);
    expect(['-15', '−15', '\u200f-١٥'].map(readNumber)).toEqual([-15, -15, -15]);
  });
  it('refuse everything else', () => {
    expect(['', ' ', '-', '.', 'abc', '1e9', '1.2.3', '0x10', 'Infinity', '5 mm'].map(readNumber)).toEqual(Array(10).fill(null));
  });
  it('step without decimal crumbs, and stop at the ends', () => {
    expect(stepped(0.1, 0.2, [0, 1])).toBe(0.3);
    expect(stepped(0.9, 0.2, [0, 1])).toBe(1);
    expect(stepped(0, -0.2, [0, 1])).toBe(0);
  });
});
