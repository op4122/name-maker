import { readFile } from 'node:fs/promises';
import { expect, type Download, type Locator, type Page } from '@playwright/test';

export const model = (page: Page): Locator => page.getByRole('region', { name: '3D preview' });

/** Waits until the preview shows the newest design. */
export async function ready(page: Page): Promise<void> {
  await expect(model(page)).toHaveAttribute('data-state', 'ready');
}
export async function open(page: Page, hash = ''): Promise<void> {
  await page.goto(`./${hash}`);
  await ready(page);
}
export async function type(page: Page, text: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill(text);
  await ready(page);
}
export async function pickFont(page: Page, name: string): Promise<void> {
  const row = page.getByRole('radio', { name, exact: true });
  await row.scrollIntoViewIfNeeded();
  await row.check({ force: true });
  await ready(page);
}
export const width = async (page: Page): Promise<number> => parseFloat((await page.getByTestId('size').innerText()).split('×')[0]!);
export const bytes = async (d: Download): Promise<Buffer> => readFile(await d.path());
export async function download(page: Page, button: string): Promise<Download> {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
  return file;
}
