/** "Spot the danger" in the built game: from More, through one clip and its look back, to the counts. */
import { expect, type Page, test } from '@playwright/test';
import data from '../../content/spot/clips.json' with { type: 'json' };

const SIZES = [{ width: 640, height: 360 }, { width: 360, height: 640 }];
const zebra = data.clips.find((clip) => clip.id === 'zebra')!;

async function visit(page: Page, lang: 'en' | 'ml', query = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(
    (record) => void (localStorage.getItem('driveaashan.save') ?? localStorage.setItem('driveaashan.save', record)),
    JSON.stringify({ v: 2, lang, settings: {}, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0 }),
  );
  await page.goto(`/?test${query}`);
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
  return errors;
}

async function open(page: Page): Promise<void> {
  await page.locator('.title-screen .btn').nth(1).click();
  await page.locator('.map-more').click();
  await page.locator('.screen-more .row').filter({ hasText: /Spot the danger|അപകടം കണ്ടെത്തൂ/ }).click();
  await expect(page.locator('.screen-spot')).toBeVisible({ timeout: 30_000 });
}

const at = (page: Page) => page.evaluate('window.spot.at') as Promise<number>;
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });

/** The clip stands still at `step`. */
async function standAt(page: Page, step: number): Promise<void> {
  await page.evaluate(`window.spot.hold = ${step}`);
  await expect.poll(() => at(page), { timeout: 60_000 }).toBe(step);
}

const onward = (page: Page) => page.evaluate('window.spot.hold = undefined');

for (const size of SIZES) {
  for (const lang of ['en', 'ml'] as const) {
    test(`a tap in time is told back with a ring, ${lang} ${size.width}x${size.height}`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize(size);
      const errors = await visit(page, lang, '&clips=zebra');
      await open(page);
      await shot(page, 'intro');
      await page.locator('.screen-spot .btn.primary').click();
      await standAt(page, zebra.dangers[0]!.from + 5);
      await shot(page, 'clip');
      await page.locator('.spot-tap').click({ position: { x: 40, y: size.height / 2 } });
      await expect(page.locator('.spot-noted')).toHaveCount(1);
      await onward(page);
      await expect(page.locator('.spot-said')).toBeVisible({ timeout: 90_000 });
      await expect(page.locator('.spot-said strong')).toHaveText(lang === 'en' ? 'Early' : 'നേരത്തേ');
      await expect(page.locator('.spot-ring')).toBeInViewport({ ratio: 0.9 });
      await expect(page.locator('.spot-said .btn')).toBeInViewport({ ratio: 1 });
      await shot(page, 'review');
      await page.locator('.spot-said .btn').click();
      await expect(page.locator('.screen-spot-end')).toBeVisible();
      await expect(page.locator('.screen-spot-end .btn.primary')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.screen-spot-end [data-row=early] dd').first()).toHaveText('1');
      await shot(page, 'end');
      await page.locator('.screen-spot-end .screen-actions .btn:not(.primary)').click();
      await expect(page.locator('.route-map')).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
}

test('Space taps, and tapping all the time counts for nothing', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, 'en', '&clips=zebra');
  await open(page);
  await page.keyboard.press('Enter');
  await standAt(page, zebra.dangers[0]!.from + 5);
  for (let i = 0; i < 6; i++) await page.keyboard.press('Space');
  await onward(page);
  await expect(page.locator('.spot-said')).toContainText('Too many taps', { timeout: 90_000 });
  // Nobody who tapped is told that they did not.
  await expect(page.locator('.spot-said')).not.toContainText('Not tapped');
  await expect(page.locator('.spot-ring')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('canvas.still')).toBeHidden();
  await shot(page, 'desktop-review');
});
