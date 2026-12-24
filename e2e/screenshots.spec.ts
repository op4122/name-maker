import { test } from '@playwright/test';
import { encodeLink } from '../core/share.ts';
import { pair, SAMPLE_TEXTS, single } from '../tests/samples.ts';
import { newDesign, newItem, type Design } from '../core/design.ts';
import { box as nameBox, model, open, ready, tab } from './helpers.ts';

/** Pictures of every sample, for the maker to check by eye. */
const mixed = single(SAMPLE_TEXTS.mixed);
const designs = {
  ...Object.fromEntries(Object.entries(SAMPLE_TEXTS).map(([name, text]) => [name, single(text, 'cairo', name === 'sentence' ? 30 : 40)])),
  'mixed-number-right': { ...mixed, items: [{ ...mixed.items[0]!, direction: 'ltr' as const, numbers: 'right' as const }] },
  'mansoor-ahlam': pair(),
  'mansoor-ahlam-bridges': { ...pair('arefruqaa', 60), hold: 'bridges' as const },
};

for (const [name, design] of Object.entries(designs)) {
  test(`picture of ${name}`, async ({ page }) => {
    await open(page, `#${encodeLink(design)}`);
    await model(page).screenshot({ path: `screenshots/stage-1/${name}.png` });
    if (name === 'mixed-number-right') await page.screenshot({ path: 'screenshots/stage-1/word-order.png' });
    if (name === 'mansoor-ahlam') await page.screenshot({ path: 'screenshots/stage-1/maker-screen.png' });
  });
}

/** The same name in two languages, the most popular kind of name stand. */
const twoLanguages: Design = {
  ...newDesign(),
  items: [
    { ...newItem('a'), text: 'لين', fontId: 'arefruqaa', size: 90, color: '#E58FA6' },
    { ...newItem('b'), text: 'Leen', fontId: 'pacifico', size: 45, height: 5.2, color: '#F4EFE6', y: -40 },
  ],
};
const LAYOUTS = { overlapping: 'Overlapping', crossed: 'Crossed', stacked: 'One above the other', 'side-by-side': 'Side by side' };

for (const [name, design] of Object.entries({ 'mansoor-ahlam': pair(), leen: twoLanguages })) {
  test(`pictures of every layout of ${name}`, async ({ page }) => {
    await open(page, `#${encodeLink(design)}`);
    for (const [file, label] of Object.entries(LAYOUTS)) {
      const button = page.getByRole('button', { name: label });
      if (!(await button.isVisible())) continue;
      await button.click();
      await ready(page);
      await model(page).screenshot({ path: `screenshots/stage-2/${name}-${file}.png` });
    }
    await page.getByRole('button', { name: 'Overlapping' }).click();
    await ready(page);
    await page.screenshot({ path: `screenshots/stage-2/${name}-screen.png` });
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'My designs' }).click();
    await page.getByRole('dialog').getByRole('img').or(page.locator('.picture img')).first().waitFor();
    await page.screenshot({ path: `screenshots/stage-2/${name}-designs.png` });
  });
}

/** Every product, made the way a person would: type the names, then choose what to make. */
const PRODUCTS = { stand: 'Name stand', 'two-names': 'Two languages', initial: 'Big initial', keychain: 'Keychain' };
const NAMES = [['منصور', 'Mansoor'], ['Leen', 'لين'], ['عبدالله', 'Abdullah'], ['فيصل', 'Faisal']];

for (const [first, second] of NAMES) {
  test(`pictures of every product of ${first}`, async ({ page }) => {
    await open(page);
    const box = nameBox(page);
    await box.fill(first!);
    await ready(page);
    for (const [file, label] of Object.entries(PRODUCTS)) {
      await tab(page, 'Product');
      await page.getByRole('button', { name: label }).click();
      if (file === 'two-names') await box.fill(second!);
      await ready(page);
      await model(page).screenshot({ path: `screenshots/stage-3a/${second}-${file}.png` });
      if (file === 'two-names') {
        await page.screenshot({ path: `screenshots/stage-3a/${second}-screen.png` });
        await page.getByRole('button', { name: 'Undo' }).click();
        await page.getByRole('button', { name: 'Undo' }).click();
      }
    }
    await tab(page, 'Backing');
    await page.getByText('On', { exact: true }).click();
    await ready(page);
    await model(page).screenshot({ path: `screenshots/stage-3a/${second}-keychain-outline.png` });
  });
}

/** The screen itself, in both languages, on a desktop and a phone. */
const SCREENS = { desktop: { width: 1360, height: 860 }, phone: { width: 412, height: 860 } };
for (const locale of ['en', 'ar']) {
  for (const [name, viewport] of Object.entries(SCREENS)) {
    test(`pictures of the ${name} screen in ${locale}`, async ({ browser }) => {
      const page = await (await browser.newContext({ locale, viewport, deviceScaleFactor: 2 })).newPage();
      await page.goto('./');
      await page.locator('#tab-product').click();
      await page.locator('.products button').nth(1).click();
      await nameBox(page).fill('Mansoor');
      await ready(page);
      for (const step of ['name', 'product', 'font', 'color', 'backing', 'download']) {
        await page.locator(`#tab-${step}`).click();
        await page.waitForLoadState('networkidle');
        await page.screenshot({ path: `screenshots/screen/${locale}-${name}-${step}.png` });
      }
    });
  }
}
