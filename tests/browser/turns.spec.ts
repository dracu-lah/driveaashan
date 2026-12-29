import { expect, test } from '@playwright/test';
import { errorsOf, firstVisit, fits, LANGS, panel, press, sheet, shot, SIZES, text } from './friends.ts';

for (const size of SIZES) {
  for (const [language, code] of LANGS) {
    test(`two take turns, ${code} ${size.name}`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.setViewportSize(size);
      const errors = errorsOf(page);
      const t = text(code);
      const tag = `${code}-${size.name}`;
      await firstVisit(page, language);
      await panel(page);
      await fits(page);
      await shot(page, `panel-${tag}`);
      await press(page, t('turns'));
      await fits(page);
      await shot(page, `who-${tag}`);
      await press(page, t('next'));
      await shot(page, `which-${tag}`);
      const rounds = (n: number) => t('rounds').replace('{n}', String(n));
      await press(page, rounds(2));
      await press(page, rounds(3));
      await press(page, t('card_reverseBay'));
      for (let turn = 0; turn < 2; turn++) {
        const hold = sheet(page).locator('.friend-hold');
        await expect(hold).toBeVisible();
        await expect(sheet(page).locator('.friend-plan, .friend-table')).toHaveCount(0);
        await fits(page);
        if (!turn) await shot(page, `pass-${tag}`);
        // A passing touch starts nothing.
        await hold.click();
        await expect(hold).toBeVisible();
        if (turn) {
          await page.reload();
          await page.waitForLoadState('networkidle');
          await page.evaluate(() => document.fonts.ready);
        }
        await sheet(page).locator('.friend-hold').click({ delay: 900 });
        await expect(page.locator('.friend-stop')).toBeVisible({ timeout: 30_000 });
        if (!turn) await shot(page, `drive-${tag}`);
        // A card over the drive would leave the button drawn but dead, so it goes.
        await page.evaluate(() => {
          const card = document.body.appendChild(document.createElement('dialog'));
          card.showModal();
        });
        await expect(page.locator('.friend-stop')).toBeHidden();
        await page.evaluate(() => document.querySelector('body > dialog:last-child')!.remove());
        // Once asks, twice stops.
        await page.keyboard.press('KeyI');
        await page.keyboard.press('KeyI');
        // What the try counted, and where the car was left.
        await expect(sheet(page)).toContainText(t('turn_out'));
        await expect(sheet(page).locator('.friend-plan')).toBeVisible();
        await fits(page);
        if (!turn) await shot(page, `own-${tag}`);
        await press(page, t('next'));
      }
      // Nobody got in, and there is still an order.
      await expect(sheet(page)).toContainText(t('nearest').replace('{name} ', ''));
      await expect(sheet(page)).toContainText('1. ');
      await expect(sheet(page).locator('.friend-table')).toHaveCount(0);
      await fits(page);
      await shot(page, `results-${tag}`);
      expect(errors).toEqual([]);
    });
  }
}
