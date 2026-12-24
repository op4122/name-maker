import { strFromU8, unzipSync } from 'fflate';
import { expect, test } from '@playwright/test';
import { DESIGN_VERSION } from '../core/design.ts';
import { box, bytes, download, menu, model, open, pickFont, ready, tab, type, width } from './helpers.ts';

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

test('starts with a sample that is ready to download', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('منصور');
  await tab(page, 'Download');
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
  await expect(page.getByText('No problems found')).toBeVisible();
});

test('typing changes the model, and fast typing ends on the last text', async ({ page }) => {
  await open(page);
  const before = await width(page);
  await type(page, 'أحلام منصور');
  expect(await width(page)).toBeGreaterThan(before * 1.5);

  await box(page).fill('');
  await box(page).pressSequentially('Ahmed Ahmed Ahmed', { delay: 5 });
  await box(page).fill('منصور');
  await ready(page);
  expect(await width(page)).toBeCloseTo(before, 1);
});

test('every font previews the text and can be chosen', async ({ page }) => {
  await open(page);
  const fonts = page.getByRole('radiogroup', { name: 'Font' });
  await type(page, 'أحلام');
  await tab(page, 'Font');
  await expect(fonts.getByRole('radio')).toHaveCount(37);
  await expect(fonts.getByText('أحلام')).toHaveCount(37);
  const before = await width(page);
  await pickFont(page, 'Lemonada');
  expect(await width(page)).not.toBeCloseTo(before, 0);
  await page.getByRole('button', { name: 'Ruqaa' }).click();
  await expect(fonts.getByRole('radio')).toHaveCount(2);
});

test('loose pieces block downloads until a fix is chosen', async ({ page }) => {
  await open(page);
  await tab(page, 'Backing');
  await page.getByRole('radio', { name: 'Nothing' }).check({ force: true });
  await ready(page);
  // The model itself says so on every tab, and leads to the list.
  await page.getByRole('button', { name: '1 problem' }).click();
  await expect(page.getByRole('tab', { name: 'Download' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('3 separate pieces')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeDisabled();
  await page.getByRole('button', { name: 'Add bridges' }).click();
  await ready(page);
  await expect(page.getByText('3 separate pieces')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
});

test('missing characters can be drawn in another font', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed أحمد');
  await pickFont(page, 'Pacifico');
  await tab(page, 'Download');
  await expect(page.getByText('Pacifico cannot draw')).toBeVisible();
  await page.getByRole('button', { name: /^Use .* for those words$/ }).click();
  await ready(page);
  await expect(page.getByText('Pacifico cannot draw')).toBeHidden();
});

test('downloads a colour 3MF, an STL, a picture and the design', async ({ page }) => {
  await open(page);
  const threeMf = await download(page, 'Download 3MF');
  expect(threeMf.suggestedFilename()).toBe('منصور.3mf');
  const xml = strFromU8(unzipSync(await bytes(threeMf))['3D/3dmodel.model']!);
  expect(xml.match(/<m:color /g)).toHaveLength(2);

  const stl = await bytes(await download(page, 'STL'));
  expect(stl.length).toBe(84 + 50 * stl.readUInt32LE(80));

  const png = await bytes(await download(page, 'Picture'));
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2000, 1500]);

  const design = JSON.parse((await bytes(await download(page, 'Design file'))).toString());
  expect(design).toMatchObject({ app: 'name-maker', version: DESIGN_VERSION, items: [{ text: 'منصور' }] });
});

test('a saved design file reopens the same', async ({ page }, info) => {
  await open(page);
  await type(page, 'Ahmed أحمد 2027');
  await pickFont(page, 'Lalezar');
  const size = await page.getByTestId('size').innerText();
  const path = info.outputPath('saved.json');
  await (await download(page, 'Design file')).saveAs(path);
  await type(page, 'x');
  await page.getByLabel('Open a design file').setInputFiles(path);
  await expect(box(page)).toHaveValue('Ahmed أحمد 2027');
  await ready(page);
  await expect(page.getByTestId('size')).toHaveText(size);
});

test('a copied link reopens the same, and the earlier design is not lost', async ({ page, context }) => {
  await open(page);
  await type(page, 'مُحَمَّدٌ');
  const size = await page.getByTestId('size').innerText();
  await menu(page, 'Copy link');
  await expect(page.getByText('Link copied')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  await type(page, 'Ahmed');
  const other = await context.newPage();
  await other.goto(link);
  await ready(other);
  await expect(box(other)).toHaveValue('مُحَمَّدٌ');
  await expect(other.getByTestId('size')).toHaveText(size);
  await other.getByRole('button', { name: 'Go back to my last design' }).click();
  await expect(box(other)).toHaveValue('Ahmed');
});

test('a broken link or file is explained and changes nothing', async ({ page }) => {
  await open(page);
  await type(page, 'أحلام');
  await page.goto('./#d=AAAABBBBCCCC');
  await expect(page.getByRole('alert')).toContainText('link is incomplete');
  await expect(box(page)).toHaveValue('أحلام');
  await page.getByLabel('Open a design file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.getByRole('alert')).toContainText('not a Name Maker design');
  await expect(box(page)).toHaveValue('أحلام');
});

test('work survives a reload', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed');
  await page.reload();
  await ready(page);
  await expect(box(page)).toHaveValue('Ahmed');
});

test('empty text leaves a clear, empty bed', async ({ page }) => {
  await open(page);
  await type(page, '  ');
  await expect(model(page).getByText('Type a name to begin')).toBeVisible();
  await tab(page, 'Download');
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeDisabled();
  await type(page, 'منصور');
  await tab(page, 'Download');
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
});

test('a font that fails to load can be tried again', async ({ page }) => {
  await open(page);
  await tab(page, 'Font');
  await page.route('**/fonts/amiri/*', (r) => r.abort());
  await page.getByRole('radio', { name: 'Amiri', exact: true }).check({ force: true });
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
  await page.unroute('**/fonts/amiri/*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await ready(page);
  await expect(page.getByRole('alert')).toBeHidden();
});

test('the 3D engine can be tried again after a failed start', async ({ page }) => {
  await page.route('**/harfbuzz*.wasm', (r) => r.abort());
  await page.goto('./#make');
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
  await page.unroute('**/harfbuzz*.wasm');
  await page.getByRole('button', { name: 'Try again' }).click();
  await ready(page);
  await tab(page, 'Download');
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
});

test('every word order can be picked, and is remembered', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('group', { name: 'Word order' })).toBeHidden();
  await type(page, 'Ahmed أحمد 2027');
  const orders = page.getByRole('group', { name: 'Word order' }).getByRole('radio');
  await expect(orders).toHaveCount(6);
  await expect(orders.first()).toBeChecked();
  await page.getByRole('radio', { name: 'Ahmed, أحمد, 2027' }).check({ force: true });
  await ready(page);
  await page.reload();
  await ready(page);
  await expect(page.getByRole('radio', { name: 'Ahmed, أحمد, 2027' })).toBeChecked();
});

test('font previews show the whole text, in the chosen order', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed أحمد 2027');
  await page.getByRole('radio', { name: 'Ahmed, أحمد, 2027' }).check({ force: true });
  await ready(page);
  await tab(page, 'Font');
  const cut = () =>
    page.locator('.specimen').evaluateAll((all) =>
      all.slice(0, 8).filter((s) => (s.firstElementChild as HTMLElement).offsetWidth > s.clientWidth + 1).length,
    );
  await expect.poll(cut).toBe(0);
});

test('the steps can be walked with the keyboard, and the menu closes by itself', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Name' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('tab', { name: 'Product' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Keychain' })).toBeVisible();
  await expect(box(page)).toBeHidden();
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeVisible();

  const more = page.getByRole('button', { name: 'More' });
  await more.click();
  await expect(page.getByRole('button', { name: 'New design' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'New design' })).toBeHidden();
  await expect(more).toBeFocused();
});

test('every colour is set in one place', async ({ page }) => {
  await open(page);
  await tab(page, 'Backing');
  await page.getByText('On', { exact: true }).click();
  await ready(page);
  await tab(page, 'Colour');
  await expect(page.getByText('3 filament colours')).toBeVisible();
  for (const part of ['منصور', 'Rim', 'Backing']) {
    await page.getByRole('group', { name: part, exact: true }).getByRole('radio', { name: 'Gold' }).check({ force: true });
    await ready(page);
  }
  await expect(page.getByText('1 filament colour', { exact: true })).toBeVisible();
});

test('the model comes back after the browser drops its picture', async ({ page }) => {
  await open(page);
  const canvas = page.locator('.stage canvas');
  /** How many different colours a coarse grid of points on the canvas has. */
  const shades = async (): Promise<number> => {
    const shot = (await canvas.screenshot()).toString('base64');
    return page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const c = new OffscreenCanvas(40, 40).getContext('2d')!;
      c.drawImage(image, 0, 0, 40, 40);
      const { data: px } = c.getImageData(0, 0, 40, 40);
      return new Set(Array.from({ length: 1600 }, (_, i) => px.slice(i * 4, i * 4 + 3).join())).size;
    }, shot);
  };
  const before = await shades();
  await canvas.evaluate(async (c: HTMLCanvasElement) => {
    const lose = c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    lose.loseContext();
    await new Promise((r) => setTimeout(r, 100));
    lose.restoreContext();
  });
  await expect.poll(shades).toBeGreaterThan(before * 0.8);
});
