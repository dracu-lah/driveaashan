import { expect, type Page, test } from '@playwright/test';
import { errorsOf, firstVisit, fits, LANGS, panel, park, press, sheet, shot, SIZES, text } from './friends.ts';

type Window_ = Window & {
  stage: { busy: boolean; names(): string[] };
  session: { run: { world: { player: { x: number; z: number; heading: number } } } };
};

const names = (page: Page) => page.evaluate(() => (window as unknown as Window_).stage.names());
/** Sets off backwards a little, and waits for the camera to come down. */
async function drive(page: Page): Promise<void> {
  await page.waitForFunction(() => !(window as unknown as Window_).stage.busy);
  await page.keyboard.press('ArrowDown', { delay: 300 });
  await page.waitForTimeout(4000);
}

for (const size of SIZES) {
  for (const [language, code] of LANGS) {
    test(`their way is followed, ${code} ${size.name}`, async ({ page, browser, baseURL }) => {
      test.setTimeout(400_000);
      await page.setViewportSize(size);
      const t = text(code);
      const tag = `${code}-${size.name}`;
      await firstVisit(page, language);
      await panel(page);
      await press(page, t('send'));
      await press(page, t('card_reverseBay'));
      await park(page, 'reverseBay');
      const url = (await sheet(page).locator('textarea').inputValue()).split(' ').at(-1)!;

      const context = await browser.newContext({ baseURL, viewport: size });
      const friend = await context.newPage();
      const errors = errorsOf(friend);
      await friend.goto(url.replace('/#', '/?test#'));
      await friend.getByRole('button', { name: language }).click();
      await press(friend, t('try'));
      await expect(friend.locator('.friend-stop')).toBeVisible();
      // Not on the first try.
      expect(await names(friend)).not.toContain('friendCar');
      await park(friend, 'reverseBay');
      await expect(sheet(friend).locator('.plan-car')).toHaveCount(2, { timeout: 30_000 });
      await fits(friend);
      const car = sheet(friend).locator('.friend-plan g').first();
      const before = await car.getAttribute('transform');
      await expect.poll(() => car.getAttribute('transform')).not.toBe(before);
      await shot(friend, `compare-cars-${tag}`);

      await press(friend, t('follow'));
      await expect(friend.locator('.friend-stop')).toBeVisible({ timeout: 30_000 });
      await expect.poll(() => names(friend)).toContain('friendCar');
      await drive(friend);
      await shot(friend, `follow-${tag}`);
      await friend.locator('.friend-stop .btn').click();
      await friend.locator('.friend-stop .btn').click();
      // Leaving comes back to the comparison, and the lines go with the try.
      await expect(sheet(friend).locator('.friend-table')).toBeVisible({ timeout: 30_000 });
      expect(await names(friend)).not.toContain('friendCar');
      expect(errors).toEqual([]);
      await context.close();
    });
  }
}

test('reduced motion shows numbered places', async ({ page, browser, baseURL }) => {
  test.setTimeout(400_000);
  const t = text('en');
  await page.setViewportSize(SIZES[0]!);
  await firstVisit(page, 'English');
  await panel(page);
  await press(page, t('send'));
  await press(page, t('card_reverseBay'));
  await park(page, 'reverseBay');
  const url = (await sheet(page).locator('textarea').inputValue()).split(' ').at(-1)!;
  const context = await browser.newContext({ baseURL, viewport: SIZES[0]!, reducedMotion: 'reduce' });
  const friend = await context.newPage();
  await friend.goto(url.replace('/#', '/?test#'));
  await friend.getByRole('button', { name: 'English' }).click();
  await press(friend, t('try'));
  await park(friend, 'reverseBay');
  await expect(sheet(friend).locator('.plan-place')).toHaveCount(6, { timeout: 30_000 });
  await expect(sheet(friend).locator('.plan-car')).toHaveCount(0);
  await shot(friend, `compare-still-en-640x360`);
  await press(friend, t('follow'));
  await expect.poll(() => names(friend)).toContain('friendCar');
  await drive(friend);
  await shot(friend, 'follow-still-en-640x360');
  await context.close();
});
