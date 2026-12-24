import { expect, test } from '@playwright/test';
import { encodeLink } from '../core/share.ts';
import { pair } from '../tests/samples.ts';
import { model, open, ready, type } from './helpers.ts';

test('fits a phone without sideways scrolling, and keeps the preview in view', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed أحمد 2027');
  await page.screenshot({ path: 'screenshots/stage-1/phone.png' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Copy link' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Undo' }).scrollIntoViewIfNeeded();
  // Problems are listed far below, so the preview itself says that there is one.
  await page.getByRole('button', { name: '1 problem' }).click();
  await expect(page.getByText('Larger than the print bed')).toBeInViewport();
  await page.getByRole('button', { name: 'Download 3MF' }).scrollIntoViewIfNeeded();
  await expect(model(page)).toBeInViewport({ ratio: 0.5 });
});

test('a finger can drag a name on the model', async ({ page }) => {
  await open(page, `#${encodeLink(pair())}`);
  await page.getByRole('radio', { name: 'أحلام' }).check({ force: true });
  const across = page.getByRole('spinbutton', { name: 'Across', exact: true });
  const before = Number(await across.inputValue());
  await page.evaluate(() => window.scrollTo(0, 0));
  const box = (await page.getByTestId('selection').boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (const step of [10, 25, 40]) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + step, y }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => Number(await across.inputValue())).toBeGreaterThan(before + 5);
  await ready(page);
  await page.screenshot({ path: 'screenshots/stage-2/phone-two-names.png' });
});

test('products slide sideways, and a stand shows standing', async ({ page }) => {
  await open(page);
  await type(page, 'فيصل');
  await page.screenshot({ path: 'screenshots/stage-3a/phone.png' });
  await page.getByRole('button', { name: 'Two languages' }).tap();
  await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toBeFocused();
  await type(page, 'Faisal');
  await expect(page.getByRole('button', { name: 'Standing' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'screenshots/stage-3a/phone-two-names.png' });
});
