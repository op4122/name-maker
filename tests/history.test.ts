import { describe, expect, it } from 'vitest';
import { newDesign, type Design } from '../core/design.ts';
import { begin, change, MAX_STEPS, redo, undo } from '../ui/maker/history.ts';

const named = (name: string): Design => ({ ...newDesign(), name });

describe('undo and redo', () => {
  it('goes back and forward one change at a time', () => {
    let h = begin(named('a'));
    h = change(h, named('b'), null, 0);
    h = change(h, named('c'), null, 0);
    h = undo(h);
    expect(h.present.name).toBe('b');
    h = undo(undo(h));
    expect(h.present.name).toBe('a');
    h = redo(redo(redo(h)));
    expect(h.present.name).toBe('c');
  });

  it('counts one stretch of typing in one field as one step', () => {
    let h = begin(named(''));
    h = change(h, named('a'), 'name', 1000);
    h = change(h, named('ab'), 'name', 1400);
    h = change(h, named('abc'), 'name', 1900);
    expect(undo(h).present.name).toBe('');
    // After a pause, or in another field, a new step begins.
    const later = change(h, named('abcd'), 'name', 4000);
    expect(undo(later).present.name).toBe('abc');
    const other = change(h, named('x'), 'size', 1950);
    expect(undo(other).present.name).toBe('abc');
  });

  it('counts one drag as one step, however long it is held still', () => {
    let h = begin(named('a'));
    h = change(h, named('b'), 'hold:1', 0);
    h = change(h, named('c'), 'hold:1', 60_000);
    expect(undo(h).present.name).toBe('a');
    h = change(h, named('d'), 'hold:2', 60_001);
    expect(undo(h).present.name).toBe('c');
  });

  it('starts a new step after an undo, and drops what was undone', () => {
    let h = begin(named('a'));
    h = change(h, named('b'), 'name', 0);
    h = undo(h);
    h = change(h, named('c'), 'name', 10);
    expect(h.future).toEqual([]);
    expect(undo(h).present.name).toBe('a');
  });

  it('ignores a change that changes nothing', () => {
    const h = begin(named('a'));
    expect(change(h, h.present, 'name', 0)).toBe(h);
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });

  it('keeps a limited number of steps', () => {
    let h = begin(named('0'));
    for (let i = 1; i <= MAX_STEPS + 20; i++) h = change(h, named(String(i)), null, i);
    expect(h.past).toHaveLength(MAX_STEPS);
    expect(h.past[0]!.name).toBe('20');
  });
});
