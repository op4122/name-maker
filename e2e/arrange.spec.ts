import { expect, test, type Page } from '@playwright/test';
import { encodeLink } from '../core/share.ts';
import { pair } from '../tests/samples.ts';
import { box as nameBox, download, bytes, menu, model, open, ready, tab, type } from './helpers.ts';

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

const field = async (page: Page, name: string): Promise<number> => Number(await page.getByRole('spinbutton', { name, exact: true }).inputValue());
const openPair = async (page: Page): Promise<void> => {
  await open(page, `#${encodeLink(pair())}`);
  await page.getByText('Exact position').click();
};
const names = (page: Page) => page.getByRole('textbox', { name: /^Name \d$/ });
async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x / 2, from.y + by.y / 2, { steps: 4 });
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 4 });
  await page.mouse.up();
  await ready(page);
}
const middle = async (page: Page, testId: string): Promise<{ x: number; y: number }> => {
  const box = (await page.getByTestId(testId).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test('a second name can be added, laid out in every suggested way, and removed', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { name: 'Layout' })).toBeHidden();
  await page.getByRole('button', { name: 'Add a name' }).click();
  await expect(nameBox(page)).toBeFocused();
  await type(page, 'أحلام');
  await expect(names(page)).toHaveCount(2);
  await expect(names(page).first()).toHaveValue('منصور');
  const heights = new Set<string>();
  for (const name of ['Overlapping', 'Crossed', 'One above the other', 'Side by side']) {
    await page.getByRole('button', { name }).click();
    await ready(page);
    await expect(page.getByRole('button', { name: /problem/ })).toBeHidden();
    heights.add(await page.getByTestId('size').innerText());
  }
  expect(heights.size).toBe(4);
  await page.getByRole('button', { name: 'Remove Name 2' }).click();
  await ready(page);
  await expect(nameBox(page)).toHaveValue('منصور');
  await expect(page.getByRole('heading', { name: 'Layout' })).toBeHidden();
});

test('dragging a name moves it, as one step to undo', async ({ page }) => {
  await openPair(page);
  await page.getByRole('button', { name: 'Top' }).click();
  await page.getByRole('radio', { name: 'أحلام' }).check({ force: true });
  const [x, y] = [await field(page, 'Across'), await field(page, 'Up')];
  await drag(page, await middle(page, 'selection'), { x: 60, y: 40 });
  expect(await field(page, 'Across')).toBeGreaterThan(x + 5);
  expect(await field(page, 'Up')).toBeLessThan(y - 3);
  await page.keyboard.press('ControlOrMeta+z');
  await ready(page);
  expect(await field(page, 'Across')).toBe(x);
  expect(await field(page, 'Up')).toBe(y);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await ready(page);
  expect(await field(page, 'Across')).toBeGreaterThan(x + 5);
});

test('the handles turn and resize a name', async ({ page }) => {
  await openPair(page);
  await page.getByRole('button', { name: 'Top' }).click();
  await page.getByRole('radio', { name: 'أحلام' }).check({ force: true });
  const centre = await middle(page, 'selection');
  const turn = await middle(page, 'handle-turn');
  // From above the name to its right: a quarter turn clockwise, which snaps to exactly 90.
  await drag(page, turn, { x: centre.x - turn.x + (centre.y - turn.y), y: centre.y - turn.y });
  expect(await field(page, 'Turn')).toBe(-90);
  await page.getByRole('button', { name: 'Undo' }).click();
  await ready(page);
  expect(await field(page, 'Turn')).toBe(0);

  await tab(page, 'Font');
  const size = await field(page, 'Font size');
  const corner = await middle(page, 'handle-size');
  const from = await middle(page, 'selection');
  await drag(page, corner, { x: (corner.x - from.x) * 0.5, y: (corner.y - from.y) * 0.5 });
  expect(await field(page, 'Font size')).toBeGreaterThan(size * 1.3);
  expect(await field(page, 'Font size')).toBeLessThan(size * 1.7);
});

test('clicking a name on the model selects it, and dragging beside it turns the view', async ({ page }) => {
  await openPair(page);
  await page.getByRole('radio', { name: 'أحلام' }).check({ force: true });
  const second = await middle(page, 'selection');
  await page.getByRole('radio', { name: 'منصور' }).check({ force: true });
  await page.mouse.click(second.x, second.y + 12);
  await expect(page.getByRole('radio', { name: 'أحلام' })).toBeChecked();
  await expect(nameBox(page)).toHaveValue('أحلام');
  // Typing into the other field chooses that name on the model too.
  await names(page).first().click();
  await expect(page.getByRole('radio', { name: 'منصور' })).toBeChecked();
  const x = await field(page, 'Across');
  const pane = (await model(page).boundingBox())!;
  await drag(page, { x: pane.x + 30, y: pane.y + 120 }, { x: 90, y: 30 });
  expect(await field(page, 'Across')).toBe(x);
});

test('typing is undone as one step, and the buttons know when there is nothing left', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  const box = nameBox(page);
  await box.fill('');
  await box.pressSequentially('Ahmed', { delay: 30 });
  await ready(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(box).toHaveValue('منصور');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(box).toHaveValue('Ahmed');
  await expect(page.getByRole('button', { name: 'Redo' })).toBeDisabled();
});

test('designs are saved on the device, reopened, deleted and brought back', async ({ page }) => {
  await open(page);
  await type(page, 'Sara');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
  await menu(page, 'New design');
  await expect(page.getByText('kept in My designs')).toBeHidden();
  await type(page, 'Ahmed');
  await page.reload();
  await ready(page);

  await page.getByRole('button', { name: 'My designs' }).click();
  const list = page.getByRole('dialog', { name: 'My designs' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await list.getByRole('button', { name: 'Open Sara' }).click();
  await ready(page);
  await expect(nameBox(page)).toHaveValue('Sara');

  // The unsaved Ahmed was kept, so nothing is lost by opening another design.
  await page.getByRole('button', { name: 'My designs' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await list.getByRole('button', { name: 'Delete Ahmed' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await list.getByRole('button', { name: 'Bring back' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
});

test('undoing back past an opened design never saves over the wrong one', async ({ page }) => {
  await open(page);
  await type(page, 'Sara');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await menu(page, 'New design');
  await type(page, 'Ahmed');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(nameBox(page)).toHaveValue('Sara');
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
});

test('an uploaded font is used, saved inside the design, and explained when it cannot be', async ({ page }, info) => {
  await open(page);
  await type(page, 'AB');
  await tab(page, 'Font');
  const upload = page.getByLabel('Upload a font file');
  await upload.setInputFiles({ name: 'web.woff2', mimeType: 'font/woff2', buffer: Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(99)]) });
  await expect(page.getByRole('alert')).toContainText('made for web pages');
  await upload.setInputFiles('tests/fixtures/own.otf');
  await ready(page);
  await expect(page.getByRole('radio', { name: 'own', exact: true })).toBeChecked();
  await expect(page.getByRole('alert')).toBeHidden();

  await menu(page, 'Copy link');
  await expect(page.getByRole('alert')).toContainText('A link cannot carry');
  const size = await page.getByTestId('size').innerText();
  const path = info.outputPath('own.json');
  const file = await download(page, 'Design file');
  expect((await bytes(file)).toString()).toContain('"own-');
  await file.saveAs(path);

  await page.reload();
  await ready(page);
  await expect(page.getByTestId('size')).toHaveText(size);
  await tab(page, 'Font');
  await page.getByRole('radio', { name: 'Cairo', exact: true }).check({ force: true });
  await ready(page);
  await page.getByLabel('Open a design file').setInputFiles(path);
  await ready(page);
  await expect(page.getByTestId('size')).toHaveText(size);
});

test('editing goes on when the browser refuses to store anything', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: { open: () => { throw new Error('blocked'); } } }));
  await open(page);
  await expect(page.getByText('This browser is not keeping your work')).toBeVisible();
  await type(page, 'Ahmed');
  await tab(page, 'Download');
  await expect(page.getByRole('button', { name: 'Download 3MF' })).toBeEnabled();
});
