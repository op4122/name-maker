import { expect, test } from '@playwright/test';
import { model, open, type } from './helpers.ts';

test('fits a phone without sideways scrolling, and keeps the preview in view', async ({ page }) => {
  await open(page);
  await type(page, 'Ahmed أحمد 2027');
  await page.screenshot({ path: 'screenshots/stage-1/phone.png' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // Problems are listed far below, so the preview itself says that there is one.
  await page.getByRole('button', { name: '1 problem' }).click();
  await expect(page.getByText('Larger than the print bed')).toBeInViewport();
  await page.getByRole('button', { name: 'Download 3MF' }).scrollIntoViewIfNeeded();
  await expect(model(page)).toBeInViewport({ ratio: 0.5 });
});
