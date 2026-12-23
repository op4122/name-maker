import { readFile } from 'node:fs/promises';
import { FontStore } from '../core/fonts/store.ts';

/** Reads fonts from disk, the way the worker reads them from the site. */
export const store = new FontStore(async (path) => {
  const b = await readFile(new URL(`../public/${path}`, import.meta.url));
  return new Uint8Array(b);
});
