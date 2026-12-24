import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DesignError, newDesign, newItem, parseDesign, serializeDesign } from '../core/design.ts';
import { decodeLink, encodeLink } from '../core/share.ts';
import { allSamples } from './samples.ts';

const codeOf = (run: () => unknown): string => {
  try {
    run();
  } catch (e) {
    if (e instanceof DesignError) return e.code;
    throw e;
  }
  return 'no error';
};

describe('design file', () => {
  it.each(allSamples())('%s reopens identically from a file', (_, design) => {
    expect(parseDesign(serializeDesign(design))).toEqual(design);
  });

  it.each(allSamples())('%s reopens identically from a link', (_, design) => {
    const link = encodeLink(design);
    expect(link).toMatch(/^d=[A-Za-z0-9_-]+$/);
    expect(decodeLink(`#${link}`)).toEqual(design);
  });

  it('keeps links short enough to send in a message', () => {
    for (const [, d] of allSamples()) expect(encodeLink(d).length).toBeLessThan(1500);
  });

  it('opens a version 1 file saved when the format was first released', () => {
    const text = readFileSync(new URL('./fixtures/design-v1.json', import.meta.url), 'utf8');
    const d = parseDesign(text);
    expect(d.items[0]!.text).toBe('منصور');
    expect(d.items[1]!.color).toBe('#D9A441');
    expect(d.hold).toBe('bridges');
  });

  it('explains what is wrong with a file it cannot open', () => {
    expect(codeOf(() => parseDesign('{}'))).toBe('not-a-design');
    expect(codeOf(() => parseDesign('[1,2]'))).toBe('not-a-design');
    expect(codeOf(() => parseDesign('null'))).toBe('not-a-design');
    expect(codeOf(() => parseDesign('hello'))).toBe('not-a-design');
    expect(codeOf(() => parseDesign('PK\u0003\u0004'))).toBe('not-a-design');
    expect(codeOf(() => parseDesign('{"app":"name-maker","ver'))).toBe('damaged');
    expect(codeOf(() => parseDesign(JSON.stringify({ ...newDesign(), version: 999 })))).toBe('newer-version');
  });

  it('explains a link that was cut off or changed', () => {
    const link = encodeLink(allSamples()[3]![1]);
    expect(codeOf(() => decodeLink(link.slice(0, link.length / 2)))).toBe('damaged');
    expect(codeOf(() => decodeLink('d=!!!'))).toBe('damaged');
    expect(codeOf(() => decodeLink('d='))).toBe('damaged');
    expect(codeOf(() => decodeLink(`d=${'A'.repeat(200_000)}`))).toBe('damaged');
  });

  it('pulls unusable values back into range instead of failing', () => {
    const item = { ...newItem('a'), size: -5, height: 1e9, color: 'red; }', fontId: 7, x: null };
    const d = parseDesign(JSON.stringify({ ...newDesign(), items: [item, 'junk'] }));
    expect(d.items).toHaveLength(1);
    expect(d.items[0]!.size).toBeGreaterThan(0);
    expect(d.items[0]!.height).toBeLessThanOrEqual(100);
    expect(d.items[0]!.color).toMatch(/^#[0-9A-F]{6}$/);
    expect(typeof d.items[0]!.fontId).toBe('string');
    expect(d.items[0]!.x).toBe(0);
  });

  it('keeps feet only under letters of its own texts', () => {
    const d = newDesign();
    const under = [{ item: 'a', letter: 2 }, { item: 'gone', letter: 0 }, { item: 'a', letter: -1 }, { item: 'a', letter: 0.5 }, 'junk'];
    const read = parseDesign(JSON.stringify({ ...d, items: [newItem('a')], product: { ...d.product, foot: { ...d.product.foot, under } } }));
    expect(read.product.foot.under).toEqual([{ item: 'a', letter: 2 }]);
  });

  it('gives repeated item ids a new id', () => {
    const d = parseDesign(JSON.stringify({ ...newDesign(), items: [newItem('a'), newItem('a')] }));
    expect(new Set(d.items.map((i) => i.id)).size).toBe(2);
  });
});

describe('links already sent', () => {
  it.each([1, 2, 3, 4, 5, 6])('still open, exactly as they were made: version %i', (version) => {
    const read = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
    // Never regenerate these files. If this fails, links that people already have stopped working.
    expect(decodeLink(read(`link-v${version}.txt`).trim())).toEqual(parseDesign(read(`design-v${version}.json`)));
  });

  it('begin at the back and leave the feet to the app if they are older than those choices', () => {
    const d = parseDesign(readFileSync(new URL('./fixtures/design-v4.json', import.meta.url), 'utf8'));
    expect(d.items.map((i) => i.start)).toEqual(d.items.map(() => 0));
    expect(d.product.foot.under).toEqual([]);
  });

  it('keep the backing behind every text if they are older than that choice', () => {
    const d = parseDesign(readFileSync(new URL('./fixtures/design-v5.json', import.meta.url), 'utf8'));
    expect(d.items.map((i) => i.backed)).toEqual([true, true]);
    const newer = parseDesign(readFileSync(new URL('./fixtures/design-v6.json', import.meta.url), 'utf8'));
    expect(newer.items.map((i) => i.backed)).toEqual([true, false]);
  });

  it('get the automatic number place if they are older than that choice', () => {
    const old = readFileSync(new URL('./fixtures/design-v1.json', import.meta.url), 'utf8');
    expect(parseDesign(old).items.map((i) => i.numbers)).toEqual(['auto', 'auto']);
  });
});
