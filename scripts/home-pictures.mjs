/**
 * Makes the product pictures of the home page from real designs, as the maker screen draws them,
 * the picture that goes with a shared address, and the icon for phones.
 * Run it with `npm run pictures` after `npm run build`, when the products change.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { newDesign, newItem } from '../core/design.ts';
import { startProduct } from '../core/products/start.ts';
import { encodeLink } from '../core/share.ts';

const OUT = new URL('../public/home/', import.meta.url);
const [WIDTH, HEIGHT] = [640, 480];
/** Darker than the usual ivory, which the light turns as white as the page. */
const CREAM = '#DCCFB6';

function design(id, names, more = {}) {
  const items = names.map(({ text, ...rest }, i) => ({ ...newItem(`t${i + 1}`), text, ...rest }));
  const first = startProduct({ ...newDesign(), items: items.slice(0, 1) }, id).design;
  const both = first.items.map((item, i) => (item.text || !items[1] ? item : { ...item, ...names[1] }));
  return { ...first, ...more, items: both, backing: { ...first.backing, ...more.backing } };
}
const PRODUCTS = {
  stand: design('stand', [{ text: 'Layla', fontId: 'titanone', color: '#1F4E5F' }], { backing: { color: CREAM } }),
  'two-names': design('two-names', [{ text: 'ليلى', color: '#C62F3B' }, { text: 'Layla' }], { backing: { color: '#26337A' } }),
  initial: design('initial', [{ text: 'Adam', fontId: 'poppins', color: '#1F4E5F' }], { backing: { color: CREAM } }),
  keychain: design('keychain', [{ text: 'Omar', fontId: 'fredoka', color: '#6B4FA0' }], { backing: { color: CREAM } }),
  plain: design('plain', [{ text: 'نور', fontId: 'lalezar', color: '#D9A441' }], { backing: { color: '#1F4E5F' } }),
};

/** Cuts a picture out of its white surroundings and stands it on the lower edge of a new one. */
async function framed([data, width, height]) {
  const image = await createImageBitmap(await (await fetch(data)).blob());
  const full = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
  full.drawImage(image, 0, 0);
  const { data: px } = full.getImageData(0, 0, image.width, image.height);
  let [minX, minY, maxX, maxY] = [image.width, image.height, 0, 0];
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const i = 4 * (y * image.width + x);
      if (Math.min(px[i], px[i + 1], px[i + 2]) > 252) continue;
      [minX, maxX, minY, maxY] = [Math.min(minX, x), Math.max(maxX, x), Math.min(minY, y), Math.max(maxY, y)];
    }
  }
  const [w, h] = [maxX - minX + 1, maxY - minY + 1];
  const scale = Math.min(width / w, height / h);
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, width, height);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, minX, minY, w, h, (width - w * scale) / 2, height - h * scale, w * scale, h * scale);
  return canvas.toDataURL('image/webp', 0.86);
}

const server = await preview({ preview: { port: 4180, strictPort: true } });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await mkdir(OUT, { recursive: true });
try {
  await Promise.all(Object.entries(PRODUCTS).map(async ([id, made]) => {
    const page = await browser.newPage({ locale: 'en', viewport: { width: 1360, height: 860 } });
    await page.goto(`http://localhost:4180/#${encodeLink(made)}`);
    await page.locator('.stage[data-state="ready"]').waitFor();
    await page.getByRole('tab', { name: 'Download' }).click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /picture/i }).click()]);
    const png = `data:image/png;base64,${(await readFile(await file.path())).toString('base64')}`;
    const webp = await page.evaluate(framed, [png, WIDTH, HEIGHT]);
    await writeFile(new URL(`${id}.webp`, OUT), Buffer.from(webp.split(',')[1], 'base64'));
    await page.close();
  }));
  const share = await browser.newPage({ locale: 'en', viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  await share.goto('http://localhost:4180/');
  await share.locator('.printed.shown').waitFor();
  await share.addStyleTag({ content: '.home .bar, .hero-form, .hero-words p { display: none } .hero.hero { min-height: 630px; padding-inline: 72px; grid-template-rows: 1fr } .hero-words { grid-area: 1 / 1; align-self: center }' });
  await share.evaluate(() => document.fonts.ready);
  await share.screenshot({ path: fileURLToPath(new URL('share.jpg', OUT)), type: 'jpeg', quality: 86 });
  // Phones round the corners themselves.
  const icon = await browser.newPage({ viewport: { width: 180, height: 180 } });
  const svg = await readFile(new URL('../icon.svg', OUT), 'utf8');
  await icon.setContent(`<style>body { margin: 0 } svg { display: block; width: 180px }</style>${svg.replace(/ rx="\d+"/, '')}`);
  await icon.screenshot({ path: fileURLToPath(new URL('../apple-touch-icon.png', OUT)) });
} finally {
  await browser.close();
  await server.close();
}
