import { describe, expect, it } from 'vitest';
import { newItem, type TextItem } from '../core/design.ts';
import { layoutItem } from '../core/text/layout.ts';
import { isRtl } from '../core/text/bidi.ts';
import { arrange, wordOrders } from '../core/text/order.ts';
import { store } from './helpers.ts';

type Order = Pick<TextItem, 'direction' | 'numbers'>;
const AUTO: Order = { direction: 'auto', numbers: 'auto' };

/** The words of a laid out line from left to right, read back from where the letters really are. */
async function printed(text: string, order: Order = AUTO, fontId = 'cairo'): Promise<string[]> {
  const { glyphs } = await layoutItem({ ...newItem('a'), text, fontId, ...order }, store);
  const line = arrange(text, order.direction, order.numbers);
  const words = [...line.matchAll(/[^\s\u200E\u200F]+/gu)].map((m) => {
    const own = glyphs.filter((g) => g.start >= m.index && g.start < m.index + m[0].length);
    return { word: m[0], x: Math.min(...own.map((g) => g.x)) };
  });
  return words.sort((a, b) => a.x - b.x).map((w) => w.word);
}

describe('where a number goes', () => {
  it('can be left, in the middle or right, in either word order', async () => {
    const text = 'Ahmed أحمد 2027';
    const at = (direction: Order['direction'], numbers: Order['numbers']) => printed(text, { direction, numbers });
    expect(await at('auto', 'auto')).toEqual(['Ahmed', '2027', 'أحمد']);
    expect(await at('ltr', 'left')).toEqual(['2027', 'Ahmed', 'أحمد']);
    expect(await at('ltr', 'middle')).toEqual(['Ahmed', '2027', 'أحمد']);
    expect(await at('ltr', 'right')).toEqual(['Ahmed', 'أحمد', '2027']);
    expect(await at('rtl', 'left')).toEqual(['2027', 'أحمد', 'Ahmed']);
    expect(await at('rtl', 'middle')).toEqual(['أحمد', '2027', 'Ahmed']);
    expect(await at('rtl', 'right')).toEqual(['أحمد', 'Ahmed', '2027']);
  });

  it('works wherever the number was typed', async () => {
    for (const text of ['2027 أحمد Ahmed', 'أحمد 2027 Ahmed', 'أحمد Ahmed 2027']) {
      expect(await printed(text, { direction: 'auto', numbers: 'left' })).toEqual(['2027', 'Ahmed', 'أحمد']);
      expect(await printed(text, { direction: 'auto', numbers: 'right' })).toEqual(['Ahmed', 'أحمد', '2027']);
    }
  });

  it('works for Arabic digits, dates and years with a letter', async () => {
    for (const number of ['٢٠٢٧', '2027/05/12', '2027م', '١٤٤٨هـ']) {
      const text = `منصور أحلام ${number}`;
      expect((await printed(text, { direction: 'auto', numbers: 'right' })).at(-1)).toBe(number);
      expect((await printed(text, { direction: 'auto', numbers: 'left' }))[0]).toBe(number);
      expect((await printed(text, { direction: 'auto', numbers: 'middle' }))[1]).toBe(number);
    }
  });

  it('keeps an Arabic phrase whole when it can', async () => {
    expect(await printed('Ahmed أحمد محمد 2027', { direction: 'ltr', numbers: 'middle' })).toEqual(['Ahmed', '2027', 'محمد', 'أحمد']);
  });

  it('changes nothing without a number, or with nothing but a number', () => {
    for (const text of ['منصور', 'Ahmed أحمد', '2027', '', '+']) {
      for (const numbers of ['left', 'middle', 'right'] as const) expect(arrange(text, 'auto', numbers)).toBe(text);
    }
  });

  it('never changes the letters, only their places', async () => {
    const inked = async (order: Order) => {
      const { glyphs, missing } = await layoutItem({ ...newItem('a'), text: 'Ahmed أحمد 2027', ...order }, store);
      return { ids: glyphs.map((g) => g.glyphId).sort((a, b) => a - b), missing };
    };
    expect(await inked({ direction: 'rtl', numbers: 'right' })).toEqual(await inked(AUTO));
  });
});

describe('the orders on offer', () => {
  const options = (text: string) => wordOrders(text, 'auto', 'auto')?.options ?? [];
  const list = (text: string) => options(text).map((o) => o.words.join(' '));

  it('are all six for two scripts and a number, the automatic one first', () => {
    expect(list('Ahmed أحمد 2027')).toEqual([
      'Ahmed 2027 أحمد',
      '2027 Ahmed أحمد',
      'Ahmed أحمد 2027',
      '2027 أحمد Ahmed',
      'أحمد 2027 Ahmed',
      'أحمد Ahmed 2027',
    ]);
  });

  it('never repeat, and are hidden when there is only one', () => {
    expect(list('أحمد 2027')).toEqual(['2027 أحمد', 'أحمد 2027']);
    expect(list('Ahmed أحمد')).toHaveLength(2);
    expect(list('منصور')).toEqual([]);
    expect(list('Ahmed')).toEqual([]);
    expect(list('  ')).toEqual([]);
  });

  it('use the first line that has a choice', () => {
    expect(list('منصور\nأحلام 2027')).toEqual(['2027 أحلام', 'أحلام 2027']);
  });

  it('match what is printed', async () => {
    for (const text of ['Ahmed أحمد 2027', 'منصور أحلام 2027', 'منصور & Ahlam 12/2027']) {
      for (const { words, ...order } of options(text)) expect(await printed(text, order)).toEqual(words);
    }
  });

  it('keep automatic as the first choice, so later edits still order themselves', () => {
    expect(options('Ahmed أحمد 2027')[0]).toMatchObject(AUTO);
    expect(isRtl('Ahmed أحمد', 'auto')).toBe(false);
  });

  it('know which one is in use', () => {
    const text = 'Ahmed أحمد 2027';
    options(text).forEach((o, i) => expect(wordOrders(text, o.direction, o.numbers)!.used).toBe(i));
    // Chosen by hand, but the same as automatic.
    expect(wordOrders(text, 'ltr', 'middle')!.used).toBe(0);
  });
});
