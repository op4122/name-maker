import { expect, test, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { box, download, bytes, menu, model, open, ready, tab, type } from './helpers.ts';

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

const names = (page: Page) => page.getByRole('textbox', { name: /^(Name|Name \d|Big letter)$/ });
const make = async (page: Page, name: string): Promise<void> => {
  await tab(page, 'Product');
  await page.getByRole('button', { name, exact: true }).click();
  await ready(page);
  await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
};
const field = async (page: Page, name: string): Promise<number> => Number(await page.getByRole('spinbutton', { name, exact: true }).inputValue());
const size = async (page: Page): Promise<number[]> => (await page.getByTestId('size').innerText()).split('×').map((s) => parseFloat(s));
/** Opens the numbers of the position. They stay open while the page does. */
const showPosition = (page: Page): Promise<void> => page.locator('details', { hasText: 'Exact position' }).evaluate((d: HTMLDetailsElement) => void (d.open = true));
const twoLanguages = async (page: Page): Promise<void> => {
  await tab(page, 'Product');
  await page.getByRole('button', { name: 'Two languages' }).click();
};
const place = async (page: Page): Promise<number[]> => [await field(page, 'Across'), await field(page, 'Up')];

test('a name becomes a keychain, and one undo brings the name back', async ({ page }) => {
  await open(page);
  const before = await size(page);
  await make(page, 'Keychain');
  const [, tall] = await size(page);
  await expect(page.getByRole('heading', { name: 'Ring' })).toBeVisible();
  await page.getByRole('radio', { name: 'Left', exact: true }).check({ force: true });
  await ready(page);
  expect((await size(page))[1]).toBeLessThan(tall!);
  await tab(page, 'Backing');
  await page.getByText('On', { exact: true }).click();
  await ready(page);
  const file = await bytes(await download(page, 'Download 3MF'));
  expect(file.subarray(0, 2).toString()).toBe('PK');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Undo' }).click();
  await ready(page);
  expect(await size(page)).toEqual(before);
  await tab(page, 'Product');
  await expect(page.getByRole('heading', { name: 'Ring' })).toBeHidden();
});

test('a two-language stand asks for the other name and keeps itself arranged', async ({ page }) => {
  await open(page);
  await type(page, 'لين');
  await twoLanguages(page);
  await expect(box(page)).toBeFocused();
  await expect(box(page)).toHaveValue('');
  await page.keyboard.type('Leen');
  await ready(page);
  await expect(page.getByRole('button', { name: 'Overlapping' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Standing' })).toBeVisible();
  await showPosition(page);
  const first = await place(page);

  // Saved, opened again and retyped: it works as a template for the next name.
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await menu(page, 'New design');
  await ready(page);
  await page.getByRole('button', { name: 'My designs' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /لين \+ Leen/ }).first().click();
  await ready(page);
  await names(page).nth(1).click();
  await showPosition(page);
  expect(await place(page)).toEqual(first);
  await type(page, 'Abdulrahman');
  expect(await place(page)).not.toEqual(first);
  await tab(page, 'Download');
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
  await expect(page.getByText('Hard to read')).toHaveCount(0);
  await tab(page, 'Name');
  await page.getByRole('button', { name: 'Undo' }).click();
  await ready(page);
  expect(await place(page)).toEqual(first);
});

test('a name can be dragged while it stands, and then stays where it was put', async ({ page }) => {
  await open(page);
  await type(page, 'لين');
  await twoLanguages(page);
  await type(page, 'Leen');
  await showPosition(page);
  const [x, y] = await place(page);
  const frame = (await page.getByTestId('selection').boundingBox())!;
  const at = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 20, at.y - 15, { steps: 4 });
  await page.mouse.move(at.x + 40, at.y - 30, { steps: 4 });
  await page.mouse.up();
  await ready(page);
  const moved = await place(page);
  expect(moved[0]).toBeGreaterThan(x! + 3);
  expect(moved[1]).toBeGreaterThan(y! + 3);
  // The model follows the pointer: what was taken hold of is still under it.
  const now = (await page.getByTestId('selection').boundingBox())!;
  expect(Math.abs(now.width - frame.width)).toBeLessThan(40);
  await type(page, 'Leena');
  expect(await place(page)).toEqual(moved);
});

test('a big initial follows the name that is typed', async ({ page }) => {
  await open(page);
  await type(page, 'وليد');
  await make(page, 'Big initial');
  await tab(page, 'Name');
  await expect(names(page).first()).toHaveValue('و');
  await page.getByRole('textbox', { name: 'Name', exact: true }).click();
  await type(page, 'Ahmed');
  await expect(page.getByRole('textbox', { name: 'Big letter' })).toHaveValue('A');
  await expect(page.getByRole('button', { name: 'Across the letter' })).toHaveAttribute('aria-pressed', 'true');
  // Back to a single name, without the letter that came with the initial.
  await make(page, 'Name stand');
  await tab(page, 'Name');
  await expect(names(page)).toHaveCount(1);
  await expect(box(page)).toHaveValue('Ahmed');
});

test('a stand says when it may fall over, and offers a deeper foot', async ({ page }) => {
  await open(page);
  await make(page, 'Big initial');
  const depth = page.getByRole('spinbutton', { name: 'Foot depth', exact: true });
  await depth.fill('8');
  await depth.blur();
  await ready(page);
  await tab(page, 'Download');
  await expect(page.getByText('May fall over')).toBeVisible();
  await page.getByRole('button', { name: /Use one wide foot, \d+ mm deep/ }).click();
  await ready(page);
  await expect(page.getByText('May fall over')).toBeHidden();
  await tab(page, 'Product');
  expect(await field(page, 'Foot depth')).toBeGreaterThan(8);
  await page.getByRole('radio', { name: 'Its own edge' }).check({ force: true });
  await ready(page);
  expect((await size(page))[2]).toBeLessThan(15);
  await expect(model(page)).toBeVisible();
});

test('a stand can have small feet instead, under the letters that are tapped', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed');
  await make(page, 'Name stand');
  await page.getByRole('radio', { name: 'Small feet' }).check({ force: true });
  await ready(page);
  const letters = page.getByRole('group', { name: 'Feet under' }).locator('.letters button');
  await expect(letters).toHaveText(['A', 'h', 'm', 'e', 'd']);
  const on = page.getByRole('group', { name: 'Feet under' }).getByRole('button', { pressed: true });
  await expect(on).toHaveText(['A', 'd']);
  await letters.nth(2).click();
  await ready(page);
  await expect(on).toHaveText(['A', 'm', 'd']);

  // With one foot left it would fall, and one click puts the feet right again.
  await letters.nth(4).click();
  await ready(page);
  await letters.nth(2).click();
  await ready(page);
  await expect(on).toHaveText(['A']);
  await tab(page, 'Download');
  await expect(page.getByText('May fall over')).toBeVisible();
  await page.getByRole('button', { name: 'Choose the letters for me' }).click();
  await ready(page);
  await expect(page.getByText('May fall over')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
  // The next name starts with feet that suit it.
  await type(page, 'Leen');
  await tab(page, 'Product');
  await expect(on).toHaveText(['L', 'n']);
});

test('a name can start further forward, and the file then turns supports on', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed');
  await tab(page, 'Font');
  await expect(page.getByRole('spinbutton', { name: 'Starts at' })).toHaveCount(0);
  await make(page, 'Big initial');
  await tab(page, 'Font');
  await page.getByRole('radio', { name: 'A', exact: true }).check({ force: true });
  await page.getByRole('spinbutton', { name: 'Letter height' }).fill('20');
  await page.getByRole('radio', { name: 'Ahmed', exact: true }).check({ force: true });
  await page.getByRole('spinbutton', { name: 'Letter height' }).fill('6');
  await ready(page);
  await tab(page, 'Download');
  await expect(page.getByText('None needed')).toBeVisible();

  await tab(page, 'Font');
  const start = page.getByRole('spinbutton', { name: 'Starts at' });
  await start.fill('10');
  await ready(page);
  await expect(page.getByText(/starts in the air/)).toBeVisible();
  // It can go as far as resting on the letter, and stays in one piece there.
  await expect(start).toHaveAttribute('aria-valuemax', '23');
  await start.fill('23');
  await ready(page);
  await tab(page, 'Download');
  await expect(page.getByText('Needed. The 3MF turns them on.')).toBeVisible();
  const settings = strFromU8(unzipSync(await bytes(await download(page, 'Download 3MF')))['Metadata/project_settings.config']!);
  expect(JSON.parse(settings).enable_support).toBe('1');

  // It is still taken hold of where it is seen.
  await tab(page, 'Name');
  await showPosition(page);
  await names(page).nth(1).click();
  const before = await place(page);
  const frame = (await page.getByTestId('selection').boundingBox())!;
  const at = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 30, at.y, { steps: 6 });
  await page.mouse.up();
  await ready(page);
  expect((await place(page))[0]).toBeGreaterThan(before[0]! + 3);
});

test('small feet are deep enough from the start, also under a big letter', async ({ page }) => {
  await open(page);
  await type(page, 'وليد');
  await make(page, 'Big initial');
  await page.getByRole('radio', { name: 'Small feet' }).check({ force: true });
  await ready(page);
  expect(await field(page, 'Feet depth')).toBeGreaterThan(35);
  await tab(page, 'Download');
  await expect(page.getByText('No problems found.')).toBeVisible();
});

test('the backing can go behind one of two names', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed');
  await tab(page, 'Backing');
  const behind = page.getByRole('group', { name: 'Backing behind' });
  await expect(behind).toHaveCount(0);
  await make(page, 'Big initial');
  const [wide] = await size(page);
  await tab(page, 'Backing');
  const [letter, name] = [behind.getByRole('button', { name: 'A', exact: true }), behind.getByRole('button', { name: 'Ahmed', exact: true })];
  await expect(behind.getByRole('button', { pressed: true })).toHaveCount(2);
  await expect(page.getByRole('spinbutton', { name: 'Bridge width' })).toHaveCount(0);

  await name.click();
  await ready(page);
  await expect(name).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('spinbutton', { name: 'Bridge width' })).toBeVisible();
  // The edge around the name is gone.
  expect((await size(page))[0]).toBeLessThan(wide! - 4);
  await tab(page, 'Download');
  await expect(page.getByText('No problems found.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();

  // Taking it from the last one passes it on, so there is always one with a backing.
  await tab(page, 'Backing');
  await letter.click();
  await ready(page);
  await expect(letter).toHaveAttribute('aria-pressed', 'false');
  await expect(name).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await ready(page);
  await tab(page, 'Backing');
  await expect(behind.getByRole('button', { pressed: true })).toHaveText(['Ahmed']);
});
