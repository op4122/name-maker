import { strFromU8, unzipSync } from 'fflate';
import { expect, test } from '@playwright/test';
import { DESIGN_VERSION } from '../core/design.ts';
import { bytes, download, model, open, pickFont, ready, type, width } from './helpers.ts';

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

test('starts with a sample that is ready to download', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue('منصور');
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
  await expect(page.getByText('No problems found')).toBeVisible();
});

test('typing changes the model, and fast typing ends on the last text', async ({ page }) => {
  await open(page);
  const before = await width(page);
  await type(page, 'أحلام منصور');
  expect(await width(page)).toBeGreaterThan(before * 1.5);

  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('');
  await page.getByRole('textbox', { name: 'Text', exact: true }).pressSequentially('Ahmed Ahmed Ahmed', { delay: 5 });
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('منصور');
  await ready(page);
  expect(await width(page)).toBeCloseTo(before, 1);
});

test('every font previews the text and can be chosen', async ({ page }) => {
  await open(page);
  const fonts = page.getByRole('radiogroup', { name: 'Font' });
  await expect(fonts.getByRole('radio')).toHaveCount(37);
  await type(page, 'أحلام');
  await expect(fonts.getByText('أحلام')).toHaveCount(37);
  const before = await width(page);
  await pickFont(page, 'Lemonada');
  expect(await width(page)).not.toBeCloseTo(before, 0);
  await page.getByRole('button', { name: 'Ruqaa' }).click();
  await expect(fonts.getByRole('radio')).toHaveCount(2);
});

test('loose pieces block downloads until a fix is chosen', async ({ page }) => {
  await open(page);
  await page.getByRole('radio', { name: 'Nothing' }).check({ force: true });
  await ready(page);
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
  await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue('Ahmed أحمد 2027');
  await ready(page);
  await expect(page.getByTestId('size')).toHaveText(size);
});

test('a copied link reopens the same, and the earlier design is not lost', async ({ page, context }) => {
  await open(page);
  await type(page, 'مُحَمَّدٌ');
  const size = await page.getByTestId('size').innerText();
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  await type(page, 'Ahmed');
  const other = await context.newPage();
  await other.goto(link);
  await ready(other);
  await expect(other.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue('مُحَمَّدٌ');
  await expect(other.getByTestId('size')).toHaveText(size);
  await other.getByRole('button', { name: 'Go back to my last design' }).click();
  await expect(other.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue('Ahmed');
});

test('a broken link or file is explained and changes nothing', async ({ page }) => {
  await open(page);
  await type(page, 'أحلام');
  await page.goto('./#d=AAAABBBBCCCC');
  await expect(page.getByRole('alert')).toContainText('link is incomplete');
  await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue('أحلام');
  await page.getByLabel('Open a design file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.getByRole('alert')).toContainText('not a Name Maker design');
  await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue('أحلام');
});

test('work survives a reload', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed');
  await page.reload();
  await ready(page);
  await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue('Ahmed');
});

test('empty text leaves a clear, empty bed', async ({ page }) => {
  await open(page);
  await type(page, '  ');
  await expect(model(page).getByText('Type a name to begin')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeDisabled();
  await type(page, 'منصور');
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
});

test('a font that fails to load can be tried again', async ({ page }) => {
  await open(page);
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
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
  await page.unroute('**/harfbuzz*.wasm');
  await page.getByRole('button', { name: 'Try again' }).click();
  await ready(page);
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
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
  await page.reload();
  await ready(page);
  await expect(page.getByRole('radio', { name: 'Ahmed, أحمد, 2027' })).toBeChecked();
});

test('font previews show the whole text, in the chosen order', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed أحمد 2027');
  await page.getByRole('radio', { name: 'Ahmed, أحمد, 2027' }).check({ force: true });
  await ready(page);
  const cut = () =>
    page.locator('.specimen').evaluateAll((all) =>
      all.slice(0, 8).filter((s) => (s.firstElementChild as HTMLElement).offsetWidth > s.clientWidth + 1).length,
    );
  await expect.poll(cut).toBe(0);
});
