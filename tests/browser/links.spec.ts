import { expect, test } from '@playwright/test';
import { errorsOf, firstVisit, fits, LANGS, panel, park, press, sheet, shot, SIZES, text } from './friends.ts';

const SAVE = 'driveaashan.save';

for (const size of SIZES) {
  for (const [language, code] of LANGS) {
    test(`a bay is sent, played and sent back, ${code} ${size.name}`, async ({ page, browser, baseURL }) => {
      test.setTimeout(400_000);
      await page.setViewportSize(size);
      const errors = errorsOf(page);
      const t = text(code);
      const tag = `${code}-${size.name}`;
      await firstVisit(page, language);
      await panel(page);
      await press(page, t('send'));
      await press(page, t('card_reverseBay'));
      await park(page, 'reverseBay');
      const words = sheet(page).locator('textarea');
      await expect(words).toBeVisible({ timeout: 30_000 });
      await fits(page);
      await shot(page, `send-${tag}`);
      const url = (await words.inputValue()).split(' ').at(-1)!;
      expect(url).toContain('#f1.p');
      await press(page, t('qr'));
      await expect(sheet(page).locator('.friend-qr')).toBeVisible();
      await shot(page, `qr-${tag}`);

      // A fresh browser, with no language chosen.
      const context = await browser.newContext({ baseURL, viewport: size });
      const friend = await context.newPage();
      const friendErrors = errorsOf(friend);
      await friend.goto(url.replace('/#', '/?test#'));
      await friend.getByRole('button', { name: language }).click();
      await expect(sheet(friend)).toContainText(t('first_counts'));
      expect(friend.url()).not.toContain('#');
      await fits(friend);
      await shot(friend, `invite-${tag}`);
      await press(friend, t('try'));
      await park(friend, 'reverseBay');
      await expect(sheet(friend).locator(".friend-table")).toBeVisible({ timeout: 30_000 });
      await fits(friend);
      await shot(friend, `compare-${tag}`);
      expect(await friend.evaluate(() => localStorage.getItem('driveaashan.friends'))).toBeNull();
      await press(friend, t('keep'));
      await expect(sheet(friend).getByRole('button', { name: t('is_kept') })).toBeDisabled();
      await press(friend, t('send_back'));
      const back = (await sheet(friend).locator('textarea').inputValue()).split(' ').at(-1)!;
      await sheet(friend).locator('.screen-actions .btn').first().click();
      await sheet(friend).locator('.screen-actions .btn').first().click();
      await press(friend, t('kept'));
      await shot(friend, `kept-${tag}`);
      await sheet(friend).locator('.friend-pick').first().click();
      await expect(sheet(friend).locator('.friend-plan')).toBeVisible();
      await fits(friend);
      await shot(friend, `kept-one-${tag}`);
      expect(friendErrors).toEqual([]);
      await context.close();

      // The open game takes the answer.
      await page.goto(back.replace('/#', '/?test#'));
      await expect(sheet(page)).toContainText(t('first_counts'));
      expect(errors).toEqual([]);
    });
  }
}

test('bad links say so and leave progress as it was', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);
  const t = text('en');
  await firstVisit(page, 'English');
  await panel(page);
  const before = await page.evaluate((key) => localStorage.getItem(key), SAVE);
  expect(before).not.toBeNull();
  const bad = [
    'f1.p', 'f1.pA', 'f1.zAAAA', 'f9.pAAAA', 'f0.pAAAA', 'f1.p<img/src=x/onerror=alert(1)>', 'f1.q%22%3E%3Cb%3E', 'f1.iAAAAAAAA',
    `f1.p${'A'.repeat(5000)}`, `f1.p${'_'.repeat(1200)}`, 'f99.zz', 'f1.P123', 'f1.p..', 'f1.i____', 'f1.q____', 'f1.p____', 'f1.pAAAAAAAAAAAAAAAA',
    'f2.iabc', 'f1.i123456', 'f1.pzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
  ];
  let shown = 0;
  for (const link of bad) {
    await page.goto(`/?test#${link}`);
    await expect(sheet(page).locator('.friend-line')).toBeVisible();
    await expect(sheet(page).locator('img, b')).toHaveCount(0);
    shown++;
  }
  expect(shown).toBe(20);
  await page.goto('/?test#f9.pAAAA');
  await expect(sheet(page)).toContainText(t('bad_newer'));
  await page.goto('/?test#f0.pAAAA');
  await expect(sheet(page)).toContainText(t('bad_old'));
  await shot(page, 'bad-old');
  expect(await page.evaluate((key) => localStorage.getItem(key), SAVE)).toBe(before);
  expect(errors).toEqual([]);
});

test('a try left unfinished says how to get a link, and shows where the car stopped', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 640, height: 360 });
  const errors = errorsOf(page);
  const t = text('en');
  await firstVisit(page, 'English');
  await panel(page);
  await press(page, t('send'));
  await shot(page, 'bays');
  for (const pick of await sheet(page).locator('.friend-pick').all()) await expect(pick).toBeInViewport({ ratio: 1 });
  await press(page, t('card_zigzag'));
  await expect(page.locator('.friend-stop')).toBeVisible({ timeout: 30_000 });
  // Once asks, twice stops.
  await page.keyboard.press('KeyI');
  await page.keyboard.press('KeyI');
  await expect(sheet(page)).toContainText(t('how_zigzag'));
  await expect(sheet(page)).toContainText(t('stopped_link'));
  await expect(sheet(page).locator('.friend-plan')).toBeVisible();
  await fits(page);
  await shot(page, 'stopped');
  expect(errors).toEqual([]);
});
