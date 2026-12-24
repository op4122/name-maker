import { expect, test, type Page } from '@playwright/test';
import { box, open, ready } from './helpers.ts';

test.use({ locale: 'ar-OM' });

const stage = (page: Page) => page.locator('.stage');
const start = async (page: Page): Promise<void> => {
  await page.goto('./#make');
  await expect(stage(page)).toHaveAttribute('data-state', 'ready');
};
const TABS = ['الاسم', 'المنتج', 'الخط', 'الألوان', 'الخلفية', 'التنزيل'];

/** Words that stay in Latin letters: file types, products and the names of programs. */
const LATIN = /3MF|STL|PNG|TTF|OTF|MB|AMS|Bambu Studio|Bambu Lab X2D|Prime tower/g;

/** Every text and label that a person would see or hear, except names of fonts and their own text. */
const english = (page: Page): Promise<string[]> =>
  page.evaluate((allowed) => {
    const latin = new RegExp(allowed, 'g');
    const found: string[] = [];
    const visible = (e: Element): boolean => e.getClientRects().length > 0;
    for (const e of document.querySelectorAll('body *')) {
      if (!visible(e) || e.closest('.font, .specimen, style, [lang=en], .tab-icon, .name-field, .layouts svg')) continue;
      const texts = [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? '');
      for (const t of [...texts, e.getAttribute('aria-label') ?? '', e.getAttribute('title') ?? '', e.getAttribute('placeholder') ?? '']) {
        if (/[A-Za-z]{2,}/.test(t.replace(latin, ''))) found.push(t);
      }
    }
    return found;
  }, LATIN.source);

test('an Arabic browser gets the whole app in Arabic, from right to left', async ({ page }) => {
  await start(page);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page).toHaveTitle('صانع الأسماء');
  // The steps are on the right and the model on the left.
  const [steps, model] = [(await page.getByRole('tablist').boundingBox())!, (await stage(page).boundingBox())!];
  expect(steps.x).toBeGreaterThan(model.x + model.width);

  await page.getByRole('tab', { name: 'المنتج' }).click();
  await page.getByRole('button', { name: 'ميدالية مفاتيح' }).click();
  await settled(page);
  for (const name of TABS) {
    await page.getByRole('tab', { name }).click();
    for (const summary of await page.locator('.panel:not([hidden]) summary').all()) await summary.click();
    expect(await english(page), name).toEqual([]);
  }
  await page.getByRole('button', { name: 'المزيد' }).click();
  expect(await english(page)).toEqual([]);
});

test('problems and notices are in Arabic too, counted the Arabic way', async ({ page }) => {
  await start(page);
  await page.getByRole('tab', { name: 'الخلفية' }).click();
  await page.getByText('بدون', { exact: true }).click();
  await settled(page);
  await page.getByRole('button', { name: 'مشكلة واحدة' }).click();
  await expect(page.getByText('3 قطع منفصلة')).toBeVisible();
  await expect(page.getByRole('button', { name: 'تنزيل 3MF' })).toBeDisabled();
  await page.getByRole('button', { name: 'إضافة جسور' }).click();
  await settled(page);
  await expect(page.getByRole('button', { name: 'تنزيل 3MF' })).toBeEnabled();

  await page.goto('./#d=AAAABBBBCCCC');
  await expect(page.getByRole('alert')).toContainText('هذا الرابط غير مكتمل');
  expect(await english(page)).toEqual([]);
  // A notice changes language with everything else.
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('alert')).toContainText('This link is incomplete');
});

test('feet, starts and the backing of one name are explained in Arabic, with letters from right to left', async ({ page }) => {
  await start(page);
  await box(page).fill('أحمد');
  await settled(page);
  await page.getByRole('tab', { name: 'المنتج' }).click();
  await page.getByRole('button', { name: 'حرف كبير واسم' }).click();
  await page.getByRole('radio', { name: 'أقدام صغيرة' }).check({ force: true });
  await settled(page);
  const letters = page.getByRole('group', { name: 'أقدام تحت' }).locator('.letters').last().getByRole('button');
  await expect(letters).toHaveText(['أ', 'ح', 'م', 'د']);
  expect((await letters.first().boundingBox())!.x).toBeGreaterThan((await letters.last().boundingBox())!.x);
  await letters.nth(1).click();
  await settled(page);
  expect(await english(page)).toEqual([]);

  await page.getByRole('tab', { name: 'الخط' }).click();
  await page.getByRole('spinbutton', { name: 'يبدأ عند' }).fill('٣');
  await settled(page);
  await expect(page.getByText('جزء منه يبدأ في الهواء')).toBeVisible();
  expect(await english(page)).toEqual([]);
  await page.getByRole('tab', { name: 'الخلفية' }).click();
  const behind = page.getByRole('group', { name: 'الخلفية وراء' }).getByRole('button');
  await expect(behind).toHaveText(['أ', 'أحمد']);
  await behind.nth(1).click();
  await settled(page);
  await expect(behind.nth(1)).toHaveAttribute('aria-pressed', 'false');
  expect(await english(page)).toEqual([]);
  await page.getByRole('tab', { name: 'التنزيل' }).click();
  await expect(page.getByRole('button', { name: 'تنزيل 3MF' })).toBeEnabled();
  expect(await english(page)).toEqual([]);
});

test('left and right on the model do not swap in Arabic', async ({ page }) => {
  await start(page);
  await page.getByRole('tab', { name: 'المنتج' }).click();
  await page.getByRole('button', { name: 'ميدالية مفاتيح' }).click();
  const x = async (name: string): Promise<number> => (await page.locator('.segments').getByText(name, { exact: true }).boundingBox())!.x;
  expect(await x('يسار')).toBeLessThan(await x('أعلى'));
  expect(await x('أعلى')).toBeLessThan(await x('يمين'));
  await page.getByRole('tab', { name: 'الاسم' }).click();
  await page.getByRole('button', { name: 'إضافة اسم' }).click();
  await box(page).fill('أحلام');
  await settled(page);
  await page.getByText('الموضع بدقة').click();
  const across = page.getByRole('slider', { name: 'أفقيًا' });
  await across.focus();
  const before = Number(await across.inputValue());
  const frame = async (): Promise<number> => (await page.getByTestId('selection').boundingBox())!.x;
  const at = await frame();
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight');
  expect(Number(await across.inputValue())).toBeGreaterThan(before);
  expect(await frame()).toBeGreaterThan(at);
});

test('sizes can be typed with the digits of an Arabic keyboard', async ({ page }) => {
  await start(page);
  await page.getByRole('tab', { name: 'الخط' }).click();
  const size = page.getByRole('spinbutton', { name: 'حجم الخط' });
  await size.click();
  await size.press('ControlOrMeta+a');
  await size.pressSequentially('٢٥');
  await size.blur();
  await expect(size).toHaveValue('25');
  await size.press('ArrowUp');
  expect(Number(await size.inputValue())).toBeGreaterThan(25);
  await size.fill('كبير');
  await size.blur();
  expect(Number(await size.inputValue())).toBeGreaterThan(25);
});

test('the language can be switched, and is remembered', async ({ page }) => {
  await start(page);
  await box(page).fill('سارة');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(box(page)).toHaveValue('سارة');
  await open(page);
  await ready(page);
  await expect(page.getByRole('tab', { name: 'Name' })).toBeVisible();
  await page.getByRole('button', { name: 'العربية' }).click();
  await page.reload();
  await expect(page.getByRole('tab', { name: 'الاسم' })).toBeVisible();
});

async function settled(page: Page): Promise<void> {
  await expect(stage(page)).toHaveAttribute('data-state', 'ready');
}
