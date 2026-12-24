import { expect, test, type Page } from '@playwright/test';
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
  await page.getByRole('button', { name: /Use a \d+ mm foot/ }).click();
  await ready(page);
  await expect(page.getByText('May fall over')).toBeHidden();
  await tab(page, 'Product');
  expect(await field(page, 'Foot depth')).toBeGreaterThan(8);
  await page.getByRole('radio', { name: 'Its own flat edge' }).check({ force: true });
  await ready(page);
  expect((await size(page))[2]).toBeLessThan(15);
  await expect(model(page)).toBeVisible();
});
