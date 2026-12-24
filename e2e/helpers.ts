import { readFile } from 'node:fs/promises';
import { expect, type Download, type Locator, type Page } from '@playwright/test';

export const model = (page: Page): Locator => page.locator('.stage');

/** Waits until the preview shows the newest design. */
export async function ready(page: Page): Promise<void> {
  await expect(model(page)).toHaveAttribute('data-state', 'ready');
}
/** Opens the maker screen, or a design link. */
export async function open(page: Page, hash = '#make'): Promise<void> {
  await page.goto(`./${hash}`);
  await ready(page);
}
export type TabName = 'Name' | 'Product' | 'Font' | 'Colour' | 'Backing' | 'Download';
export const tab = (page: Page, name: TabName): Promise<void> => page.getByRole('tab', { name }).click();
/** The field of the name that is chosen, on the Name tab. */
export const box = (page: Page): Locator => page.locator('.chosen textarea');
export async function type(page: Page, text: string): Promise<void> {
  await tab(page, 'Name');
  await box(page).fill(text);
  await ready(page);
}
/** An action from the menu. */
export async function menu(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name, exact: true }).click();
}
export async function pickFont(page: Page, name: string): Promise<void> {
  await tab(page, 'Font');
  const row = page.getByRole('radio', { name, exact: true });
  await row.scrollIntoViewIfNeeded();
  await row.check({ force: true });
  await ready(page);
}
export const width = async (page: Page): Promise<number> => parseFloat((await page.getByTestId('size').innerText()).split('×')[0]!);
export const bytes = async (d: Download): Promise<Buffer> => readFile(await d.path());
export async function download(page: Page, button: string): Promise<Download> {
  await tab(page, 'Download');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button, exact: true }).click()]);
  return file;
}
