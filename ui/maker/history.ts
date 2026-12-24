export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  /** What the last change was about, and when. Changes that belong together share one step. */
  key: string | null;
  at: number;
}

export const MAX_STEPS = 100;
const PAUSE = 1000;

export const begin = <T>(present: T): History<T> => ({ past: [], present, future: [], key: null, at: 0 });

/**
 * Records a change. Changes with the same key join into one step while they follow each other
 * quickly. Keys that start with "hold:" name one drag, which stays one step until it ends.
 */
export function change<T>(h: History<T>, next: T, key: string | null, now: number): History<T> {
  if (next === h.present) return h;
  const joins = key !== null && key === h.key && (key.startsWith('hold:') || now - h.at < PAUSE);
  return { past: joins ? h.past : [...h.past, h.present].slice(-MAX_STEPS), present: next, future: [], key, at: now };
}

/** Finishes the last change without a step of its own, for what the app works out by itself. */
export const amend = <T>(h: History<T>, present: T): History<T> => ({ ...h, present });

export function undo<T>(h: History<T>): History<T> {
  const present = h.past.at(-1);
  return present !== undefined ? { past: h.past.slice(0, -1), present, future: [h.present, ...h.future], key: null, at: 0 } : h;
}

export function redo<T>(h: History<T>): History<T> {
  const [present, ...future] = h.future;
  return present !== undefined ? { past: [...h.past, h.present], present, future, key: null, at: 0 } : h;
}
