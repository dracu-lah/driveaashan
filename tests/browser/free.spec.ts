/** The free drive: chosen from the vehicle list, driven without lessons, left at will. */
import { expect, type Page, test } from '@playwright/test';

const SIZES = [{ width: 640, height: 360 }, { width: 360, height: 640 }];
const WORDS = {
  en: { free: /^Free drive(?! in)/, town: 'Town', night: /^Night/, rain: /^Rain/, start: 'Start' },
  ml: { free: /^വെറുതെ ഒരു ഡ്രൈവ്/, town: 'ടൗൺ', night: /^രാത്രി/, rain: /^മഴ/, start: 'തുടങ്ങൂ' },
};

const ready = (page: Page) => expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });
const world = <T>(page: Page, what: string) => page.evaluate(`window.session.run.world.${what}`) as Promise<T>;

async function open(page: Page, lang: 'en' | 'ml'): Promise<void> {
  await page.addInitScript(
    (record) => void localStorage.setItem('driveaashan.save', record),
    JSON.stringify({ v: 1, lang, settings: {}, stars: { '1.1': 3 }, seenVariants: {}, finishedScenes: {}, tripLeg: 0 }),
  );
  await page.goto('/?test');
  await ready(page);
  await page.locator('.title-screen .btn').nth(1).click();
  await page.locator('.route-map .vehicle').click();
  await page.getByRole('button', { name: WORDS[lang].free }).click();
}

for (const size of SIZES) {
  for (const lang of ['en', 'ml'] as const) {
    test(`free drive in the town, night and rain, at ${size.width} in ${lang}`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize(size);
      await open(page, lang);
      await page.getByRole('button', { name: WORDS[lang].town }).click();
      await page.getByRole('switch', { name: WORDS[lang].night }).click();
      await page.getByRole('switch', { name: WORDS[lang].rain }).click();
      await shot(page, `choose-${lang}-${size.width}`);
      await page.getByRole('button', { name: WORDS[lang].start }).click();
      await expect.poll(() => world(page, 'level.id'), { timeout: 30_000 }).toBe('town.10');
      expect([await world(page, 'light'), await world(page, 'weather'), await world(page, 'level.stars.careful.length > 0')]).toEqual(['night', 'rain', true]);
      expect(await world(page, 'config.pathHelp')).toBe('off');
      await page.keyboard.down('ArrowUp');
      await expect.poll(() => world<number>(page, 'player.speed'), { timeout: 30_000 }).toBeGreaterThan(2);
      // The night scene may still be building under software drawing.
      await page.waitForTimeout(5000);
      await shot(page, `drive-${lang}-${size.width}`);
      await page.keyboard.up('ArrowUp');
    });
  }
}

test('the village road by day, and back to the map from the pause menu', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, 'en');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect.poll(() => world(page, 'level.id'), { timeout: 30_000 }).toBe('1.6');
  expect([await world(page, 'light'), await world(page, 'weather')]).toEqual(['day', 'dry']);
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => world<number>(page, 'player.speed'), { timeout: 30_000 }).toBeGreaterThan(2);
  await shot(page, 'village');
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(page.locator('.route-map')).toBeVisible();
});
