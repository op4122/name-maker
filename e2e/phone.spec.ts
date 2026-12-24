import { expect, test } from '@playwright/test';
import { encodeLink } from '../core/share.ts';
import { pair } from '../tests/samples.ts';
import { box, model, open, ready, tab, type, type TabName } from './helpers.ts';

const TABS: TabName[] = ['Name', 'Product', 'Font', 'Colour', 'Backing', 'Download'];

test('the model and the steps stay on a phone screen, whatever is open', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed أحمد 2027');
  await page.screenshot({ path: 'screenshots/stage-1/phone.png' });
  for (const name of TABS) {
    await tab(page, name);
    const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
    expect(Math.max(...overflow), name).toBeLessThanOrEqual(0);
    await expect(model(page)).toBeInViewport({ ratio: 1 });
    for (const other of TABS) await expect(page.getByRole('tab', { name: other })).toBeInViewport({ ratio: 1 });
  }
  await tab(page, 'Name');
  await page.getByRole('button', { name: '1 problem' }).click();
  await expect(page.getByText('Larger than the print bed')).toBeInViewport();
  await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('button', { name: 'My designs' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeInViewport({ ratio: 1 });
});

for (const [name, width, height] of [['the smallest phones', 320, 568], ['a phone on its side', 844, 390], ['an upright tablet', 820, 1180], ['an open keyboard', 412, 420]] as const) {
  test(`nothing is cut off on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll('header button, .tabs button, .panel:not([hidden]) *')]
        .filter((e) => e.getClientRects().length > 0)
        .filter((e) => {
          const { left, right } = e.getBoundingClientRect();
          return left < -1 || right > innerWidth + 1 || (e.matches('button') && e.scrollWidth > e.clientWidth + 1);
        })
        .map((e) => e.textContent),
    );
    expect(cut).toEqual([]);
    const stage = (await model(page).boundingBox())!;
    expect(stage.width).toBeGreaterThan(300);
    expect(stage.height).toBeGreaterThan(150);
    await expect(box(page)).toBeInViewport({ ratio: 1 });
  });
}

test('every letter of a long name can be tapped to give it a foot, on the smallest phones too', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  await type(page, 'Abdulrahman');
  await tab(page, 'Product');
  await page.getByRole('button', { name: 'Name stand' }).tap();
  await page.getByRole('radio', { name: 'Small feet' }).check({ force: true });
  await ready(page);
  const letters = page.locator('.letters button');
  await expect(letters).toHaveCount(11);
  for (const letter of await letters.all()) {
    await letter.scrollIntoViewIfNeeded();
    const { x, width, height } = (await letter.boundingBox())!;
    expect(x + width).toBeLessThanOrEqual(320);
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(40);
  }
  await letters.nth(5).tap();
  await ready(page);
  await expect(letters.nth(5)).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('a finger can drag a name on the model', async ({ page }) => {
  await open(page, `#${encodeLink(pair())}`);
  await page.getByRole('textbox', { name: 'Name 2' }).tap();
  await page.getByText('Exact position').tap();
  const across = page.getByRole('spinbutton', { name: 'Across', exact: true });
  const before = Number(await across.inputValue());
  const frame = (await page.getByTestId('selection').boundingBox())!;
  const [x, y] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (const step of [10, 25, 40]) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + step, y }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => Number(await across.inputValue())).toBeGreaterThan(before + 5);
  await ready(page);
  await page.screenshot({ path: 'screenshots/stage-2/phone-two-names.png' });
});

test('a stand shows standing, and asks for the other name', async ({ page }) => {
  await open(page);
  await type(page, 'فيصل');
  await tab(page, 'Product');
  await page.screenshot({ path: 'screenshots/stage-3a/phone.png' });
  await page.getByRole('button', { name: 'Two languages' }).tap();
  await expect(page.getByRole('textbox', { name: 'Name 2' })).toBeFocused();
  await type(page, 'Faisal');
  await expect(page.getByRole('button', { name: 'Standing' })).toBeVisible();
  await page.screenshot({ path: 'screenshots/stage-3a/phone-two-names.png' });
});

for (const [width, height] of [[320, 568], [412, 860], [844, 390], [820, 1180]] as const) {
  test(`the home page fits a screen of ${width} by ${height}, and the mark leads back to it`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await page.getByLabel('Try a name').fill('Abdulrahman Al-Abdulrahman');
    await expect(page.locator('.printed.shown')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'Design it' }).click();
    await ready(page);
    const mark = page.getByRole('link', { name: 'Name Maker, home page' });
    await expect(mark).toBeInViewport({ ratio: 1 });
    const size = (await mark.boundingBox())!;
    expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(32);
    await mark.click();
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
  });
}
