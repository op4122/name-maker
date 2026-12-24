import { test } from '@playwright/test';
import { encodeLink } from '../core/share.ts';
import { pair, SAMPLE_TEXTS, single } from '../tests/samples.ts';
import { newDesign, newItem, type Design, type FootStyle } from '../core/design.ts';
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
      await page.goto('./#make');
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

for (const locale of ['en', 'ar']) {
  for (const [name, viewport] of Object.entries(SCREENS)) {
    test(`pictures of the ${name} home page in ${locale}`, async ({ browser }) => {
      const page = await (await browser.newContext({ locale, viewport, deviceScaleFactor: 2, reducedMotion: 'reduce' })).newPage();
      await page.goto('./');
      await page.locator('.printed.shown').waitFor();
      await page.locator('footer').scrollIntoViewIfNeeded();
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: `screenshots/home/${locale}-${name}.png`, fullPage: true });
    });
  }
}

/** Names that start at different distances from the back, and the three ways to stand. */
const across = (letter: string, name: string, fontId: string, start: number, style: FootStyle): Design => ({
  ...newDesign(),
  backing: { ...newDesign().backing, thickness: 3 },
  items: [
    { ...newItem('a'), text: letter, fontId, size: 110, height: 20, color: '#D9A441' },
    { ...newItem('b'), text: name, fontId, size: 38, height: 8, start, y: -4 },
  ],
  product: { ...newDesign().product, kind: 'stand', foot: { style, depth: 40, thickness: 4, under: [] } },
});
const alone = (text: string, fontId: string, style: FootStyle): Design => ({
  ...single(text, fontId, 48),
  product: { ...newDesign().product, kind: 'stand', foot: { style, depth: 35, thickness: 4, under: [] } },
});
const STANDS: Record<string, Design> = {
  'ahmed-back': across('A', 'Ahmed', 'poppins', 0, 'plate'),
  'ahmed-middle': across('A', 'Ahmed', 'poppins', 12, 'feet'),
  'ahmed-front': across('A', 'Ahmed', 'poppins', 23, 'feet'),
  'walid-front': across('و', 'وليد', 'cairo', 23, 'feet'),
  'mansoor-feet': alone('منصور', 'cairo', 'feet'),
  'bayan-feet': alone('بيان', 'cairo', 'feet'),
  'yousef-feet': alone('Yousef', 'pacifico', 'feet'),
  'ahmed-feet': alone('Ahmed', 'poppins', 'feet'),
  'ahmed-flat': alone('Ahmed', 'poppins', 'flat'),
};
const bare = (design: Design, which: number): Design => ({ ...design, items: design.items.map((i, k) => ({ ...i, backed: k !== which })) });
const big = (letter: string, name: string, start: number): Design => {
  const d = across(letter, name, /[a-z]/i.test(name) ? 'poppins' : 'cairo', start, 'plate');
  return { ...d, items: d.items.map((i, k) => ({ ...i, height: k ? 7 : 5 })) };
};
Object.assign(STANDS, {
  'ahmed-only-letter-backed': bare(big('A', 'Ahmed', 0), 1),
  'ahmed-only-name-backed': bare(big('A', 'Ahmed', 0), 0),
  'ahmed-front-only-letter-backed': bare(big('A', 'Ahmed', 8), 1),
  'walid-front-only-letter-backed': bare(big('و', 'وليد', 8), 1),
});
for (const [name, design] of Object.entries(STANDS)) {
  test(`picture of the stand ${name}`, async ({ page }) => {
    await open(page, `#${encodeLink(design)}`);
    await model(page).screenshot({ path: `screenshots/stage-3a/stand-${name}.png` });
  });
}
for (const locale of ['en', 'ar']) {
  for (const [name, viewport] of Object.entries(SCREENS)) {
    test(`pictures of the standing and starting settings on a ${name} in ${locale}`, async ({ browser }) => {
      const page = await (await browser.newContext({ locale, viewport, deviceScaleFactor: 2 })).newPage();
      await open(page, `#${encodeLink(locale === 'ar' ? STANDS['walid-front']! : STANDS['ahmed-front']!)}`);
      await page.locator('#tab-product').click();
      await page.locator('#panel-product .letters').last().scrollIntoViewIfNeeded();
      await page.screenshot({ path: `screenshots/screen/${locale}-${name}-feet.png` });
      await page.locator('#tab-font').click();
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: `screenshots/screen/${locale}-${name}-start.png` });
      await page.locator('#tab-backing').click();
      await page.locator('.names button').last().click();
      await ready(page);
      await page.screenshot({ path: `screenshots/screen/${locale}-${name}-behind.png` });
    });
  }
}
