// Downloads the full TTF and licence of every font in the catalog from one fixed
// commit of google/fonts, and records which characters each font can draw.
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { FONTS } from '../core/fonts/catalog.ts';
import * as hb from 'harfbuzzjs';

const COMMIT = 'ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9';
const BASE = `https://raw.githubusercontent.com/google/fonts/${COMMIT}/ofl`;
const OUT = new URL('../public/fonts/', import.meta.url);
/** Only blocks a name could use, to keep the coverage file small. */
const BLOCKS = [[0x20, 0x24f], [0x300, 0x36f], [0x600, 0x6ff], [0x750, 0x77f], [0x8a0, 0x8ff], [0x1e00, 0x1eff], [0x2010, 0x2044], [0x20a0, 0x20cf], [0x2100, 0x214f], [0x2190, 0x21ff], [0x2500, 0x27bf], [0xfb50, 0xfdff], [0xfe70, 0xfeff]];

const exists = (url) => access(url).then(() => true, () => false);
async function download(url, target) {
  if (await exists(target)) return;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  await writeFile(target, new Uint8Array(await res.arrayBuffer()));
}

function ranges(codePoints) {
  const out = [];
  for (const cp of [...codePoints].sort((a, b) => a - b)) {
    if (!BLOCKS.some(([a, b]) => cp >= a && cp <= b)) continue;
    const last = out.at(-1);
    if (last && last[1] === cp - 1) last[1] = cp;
    else out.push([cp, cp]);
  }
  return out;
}

const coverage = {};
const queue = [...FONTS];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let f = queue.shift(); f; f = queue.shift()) {
    const dir = new URL(`${f.id}/`, OUT);
    await mkdir(dir, { recursive: true });
    await Promise.all([
      download(`${BASE}/${f.id}/${encodeURIComponent(f.source)}`, new URL(f.file, dir)),
      download(`${BASE}/${f.id}/OFL.txt`, new URL('OFL.txt', dir)),
    ]);
    const face = new hb.Face(new hb.Blob(new Uint8Array(await readFile(new URL(f.file, dir)))));
    coverage[f.id] = ranges(face.collectUnicodes());
  }
}));
const sorted = Object.fromEntries(FONTS.map((f) => [f.id, coverage[f.id]]));
await writeFile(new URL('../core/fonts/coverage.json', import.meta.url), JSON.stringify(sorted).replaceAll('],"', '],\n"') + '\n');
console.log(`${FONTS.length} fonts ready`);
