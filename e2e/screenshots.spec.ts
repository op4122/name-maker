import { test } from '@playwright/test';
import { encodeLink } from '../core/share.ts';
import { pair, SAMPLE_TEXTS, single } from '../tests/samples.ts';
import { model, open } from './helpers.ts';

/** Pictures of every sample, for the maker to check by eye. */
const designs = {
  ...Object.fromEntries(Object.entries(SAMPLE_TEXTS).map(([name, text]) => [name, single(text, 'cairo', name === 'sentence' ? 30 : 40)])),
  'mansoor-ahlam': pair(),
  'mansoor-ahlam-bridges': { ...pair('arefruqaa', 60), hold: 'bridges' as const },
};

for (const [name, design] of Object.entries(designs)) {
  test(`picture of ${name}`, async ({ page }) => {
    await open(page, `#${encodeLink(design)}`);
    await model(page).screenshot({ path: `screenshots/stage-1/${name}.png` });
    if (name === 'mansoor-ahlam') await page.screenshot({ path: 'screenshots/stage-1/maker-screen.png' });
  });
}
