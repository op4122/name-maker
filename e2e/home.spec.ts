import { expect, test, type Page } from '@playwright/test';
import { encodeLink } from '../core/share.ts';
import { pair } from '../tests/samples.ts';
import { box, menu, open, ready, tab, type, width } from './helpers.ts';

const headline = (page: Page) => page.getByRole('heading', { name: 'From a name to something you can hold' });
const home = async (page: Page): Promise<void> => {
  await page.goto('./');
  await expect(headline(page)).toBeVisible();
};
const siteName = (page: Page) => page.getByRole('link', { name: 'Name Maker, home page' });
const field = (page: Page) => page.getByLabel('Try a name');
const startWith = async (page: Page, name: string): Promise<void> => {
  await field(page).fill(name);
  await page.getByRole('button', { name: 'Design it' }).click();
  await ready(page);
};
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });

test('a name typed on the home page is ready to design', async ({ page }) => {
  await home(page);
  await expect(page).toHaveTitle('Name Maker: names to print in 3D');
  await field(page).fill('Noura');
  await expect(page.locator('.printed text').first()).toHaveText('Noura');
  await field(page).press('Enter');
  await ready(page);
  await expect(page).toHaveURL(/#make$/);
  await expect(page).toHaveTitle('Name Maker');
  await expect(box(page)).toHaveValue('Noura');
  await tab(page, 'Product');
  await expect(page.getByRole('button', { name: 'Name stand' })).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Download');
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
});

test('the site name leads home, and nothing is lost on the way', async ({ page }) => {
  await home(page);
  await startWith(page, 'Noura');
  await type(page, 'Noura A');
  await siteName(page).click();
  await expect(headline(page)).toBeVisible();
  await expect(page).not.toHaveURL(/#/);
  await expect(page.locator('.stage')).toBeHidden();
  // Undo belongs to the maker screen, so here it only works on the field.
  await page.keyboard.press('Control+z');

  await page.getByRole('button', { name: 'Continue with Noura A' }).click();
  await ready(page);
  await expect(box(page)).toHaveValue('Noura A');
  await undo(page).click();
  await expect(box(page)).toHaveValue('Noura');

  await page.goBack();
  await expect(headline(page)).toBeVisible();
  await page.goForward();
  await expect(box(page)).toHaveValue('Noura');
  await page.reload();
  await ready(page);
  await expect(box(page)).toHaveValue('Noura');
});

test('the site name can still be opened in a new tab', async ({ page, context }) => {
  await open(page);
  const [other] = await Promise.all([context.waitForEvent('page'), siteName(page).click({ modifiers: ['ControlOrMeta'] })]);
  await expect(headline(other)).toBeVisible();
  await expect(page.locator('.stage')).toBeVisible();
});

test('starting without a name asks for one', async ({ page }) => {
  await home(page);
  await page.getByRole('button', { name: 'Design it' }).click();
  await expect(box(page)).toBeFocused();
  await expect(box(page)).toHaveValue('');
  await page.keyboard.type('Zed');
  await ready(page);
  await siteName(page).click();
  await expect(page.getByRole('button', { name: 'Continue with Zed' })).toBeVisible();
  // The empty start and the sample are nothing to keep.
  await expect(page.getByRole('heading', { name: 'My designs' })).toBeHidden();
});

test('every product starts from the home page', async ({ page }) => {
  for (const name of ['Name stand', 'Two languages', 'Big initial', 'Keychain', 'Plain name']) {
    await page.goto('./#home');
    await field(page).fill('Sara');
    await page.getByRole('button', { name }).click();
    await ready(page);
    // The other language is still missing, so it is asked for.
    if (name === 'Two languages') await expect(box(page)).toBeFocused();
    await tab(page, 'Product');
    await expect(page.locator('.products').getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    await tab(page, 'Name');
    await expect(page.locator('textarea').filter({ hasText: 'Sara' })).toHaveCount(1);
    await siteName(page).click();
    await expect(headline(page)).toBeVisible();
  }
});

test('a new start keeps the design that was not saved', async ({ page }) => {
  await home(page);
  await startWith(page, 'First');
  await siteName(page).click();
  await startWith(page, 'Second');
  await expect(page.getByRole('button', { name: 'Go back to my last design' })).toBeVisible();
  await siteName(page).click();
  const mine = page.getByRole('region', { name: 'My designs' });
  await expect(mine.getByRole('button')).toHaveCount(1);
  await mine.getByRole('button', { name: 'First' }).click();
  await ready(page);
  await expect(box(page)).toHaveValue('First');
});

test('a saved design opens from the home page and is saved in the same place', async ({ page }) => {
  await open(page);
  await type(page, 'Salma');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  // A fresh visit, as on another day.
  await home(page);
  await page.reload();
  await page.getByRole('region', { name: 'My designs' }).getByRole('button', { name: 'Salma' }).click();
  await ready(page);
  await type(page, 'Salma B');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await siteName(page).click();
  await expect(page.getByRole('region', { name: 'My designs' }).getByRole('button')).toHaveText(['Salma B']);
});

test('going on leads to the design that is named, also with a second tab open', async ({ page, context }) => {
  await home(page);
  await startWith(page, 'Here');
  const other = await context.newPage();
  await home(other);
  await startWith(other, 'There');
  await siteName(page).click();
  await page.getByRole('button', { name: 'Continue with Here' }).click();
  await expect(box(page)).toHaveValue('Here');
});

test('a long name starts at a size that fits the bed', async ({ page }) => {
  await home(page);
  for (const [name, product] of [['Abdulrahman', 'Name stand'], ['Abdulrahman Al-Abdulrahman', 'Name stand'], ['Christopher', 'Big initial'], ['عبدالرحمن بن عبدالعزيز آل عبدالرحمن', 'Plain name']] as const) {
    await field(page).fill(name);
    await expect(page.locator('.printed text').first()).toHaveText(name);
    await page.getByRole('button', { name: product }).click();
    await ready(page);
    await expect(page.getByTestId('size')).toBeVisible();
    const wide = await width(page);
    expect(wide, name).toBeGreaterThan(150);
    expect(wide, name).toBeLessThan(235);
    await expect(page.getByRole('button', { name: /problem/ })).toBeHidden();
    await siteName(page).click();
  }
});

test('a design link opens the design, not the home page', async ({ page }) => {
  await page.goto(`./#${encodeLink(pair())}`);
  await ready(page);
  await expect(page).toHaveURL(/#make$/);
  await siteName(page).click();
  await expect(headline(page)).toBeVisible();
  await page.goBack();
  await ready(page);
  await expect(page.locator('textarea')).toHaveCount(2);
});

test('an open list closes when the browser goes back', async ({ page }) => {
  await home(page);
  await startWith(page, 'Noura');
  await menu(page, 'My designs');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toBeHidden();
  await field(page).fill('Works');
});

test('without a connection the maker screen says so and can be tried again', async ({ page, context }) => {
  await page.route('**/Maker-*.js', (r) => r.abort());
  await home(page);
  await field(page).fill('Noura');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Design it' }).click();
  await expect(page.getByRole('status')).toContainText('Check your connection');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('a page left open during an update fetches the new maker screen, with the name', async ({ page }) => {
  let missing = true;
  await page.route('**/Maker-*.js', (r) => (missing ? r.fulfill({ status: 404 }) : r.continue()));
  await home(page);
  await field(page).fill('Noura');
  page.once('framenavigated', () => (missing = false));
  page.once('domcontentloaded', () => (missing = false));
  await page.getByRole('button', { name: 'Design it' }).click();
  await ready(page);
  await expect(box(page)).toHaveValue('Noura');
});

test('a crash never leaves an empty page, and a new start works again', async ({ page }) => {
  await home(page);
  // The maker screen cannot name a new design without this.
  await page.evaluate(() => Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: undefined }));
  await field(page).fill('Noura');
  await page.getByRole('button', { name: 'Design it' }).click();
  await expect(page.getByRole('status')).toContainText('Something went wrong');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await siteName(page).click();
  await page.evaluate(() => delete (crypto as { randomUUID?: unknown }).randomUUID);
  await startWith(page, 'Salma');
  await expect(box(page)).toHaveValue('Salma');
});

test.describe('in Arabic', () => {
  test.use({ locale: 'ar-OM' });
  test('the home page is Arabic and runs from right to left', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('h1')).toHaveText('من اسم مكتوب إلى قطعة ملموسة');
    const latin = await page.locator('.home').innerText();
    expect(latin.replace(/3MF|STL|Bambu Studio|English/g, '')).not.toMatch(/[A-Za-z]/);
    await page.locator('#try').fill('نورة');
    await page.getByRole('button', { name: 'بدء التصميم' }).click();
    await ready(page);
    await expect(box(page)).toHaveValue('نورة');
    await page.getByRole('link', { name: 'صانع الأسماء، الصفحة الرئيسية' }).click();
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('From a name to something you can hold');
  });
});
