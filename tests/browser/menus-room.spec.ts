/** The menus and the buttons over a drive: each way in is in view, and nothing stands on a thumb's button. */
import { expect, type Page, test } from '@playwright/test';

const SIZES = [{ width: 640, height: 360 }, { width: 360, height: 640 }, { width: 844, height: 390 }];

async function open(page: Page, lang: 'en' | 'ml', query = ''): Promise<void> {
  await page.addInitScript(
    (record) => void localStorage.setItem('driveaashan.save', record),
    JSON.stringify({ v: 1, lang, settings: {}, stars: { '1.1': 3 }, seenVariants: {}, finishedScenes: {}, tripLeg: 0 }),
  );
  await page.goto(`/?test${query}`);
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
}

/** Elements of `selector` that are not wholly on the screen or are scrolled out of their list. */
const hidden = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((elements) =>
    elements.filter((element) => {
      const box = element.getBoundingClientRect();
      const list = element.closest('.screen-body')?.getBoundingClientRect();
      return box.top < 0 || box.left < 0 || box.right > innerWidth || box.bottom > (list?.bottom ?? innerHeight) + 0.5;
    }).map((element) => element.textContent),
  );

for (const size of SIZES) {
  for (const lang of ['en', 'ml'] as const) {
    test(`free drive and friends are on the title, and every vehicle row is in view, ${size.width} ${lang}`, async ({ page }) => {
      await page.setViewportSize(size);
      await open(page, lang);
      await expect(page.locator('.title-screen .post .btn')).toHaveCount(6);
      expect(await hidden(page, '.title-screen .post .btn')).toEqual([]);
      await page.locator('.title-screen .post .btn').nth(4).click();
      await expect(page.locator('.screen-free input[role="switch"]')).toHaveCount(2);
      expect(await hidden(page, '.screen-free :is(.row, .switch)')).toEqual([]);
      await page.locator('.screen-free .screen-actions .btn').first().click();
      await page.locator('.title-screen .post .btn').nth(1).click();
      await page.locator('.route-map .vehicle').click();
      expect(await hidden(page, '.screen-vehicles .row')).toEqual([]);
    });
  }
}

/** Selectors of the buttons that `one` covers. */
const under = (page: Page, one: string) =>
  page.evaluate((selector) => {
    const top = document.querySelector(selector)!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>('.hud .control:not(.control-steer)')]
      .filter((control) => {
        const box = control.getBoundingClientRect();
        return control.checkVisibility({ visibilityProperty: true }) && box.left < top.right && box.right > top.left && box.top < top.bottom && box.bottom > top.top;
      })
      .map((control) => control.className);
  }, one);

for (const size of [SIZES[0]!, SIZES[2]!]) {
  for (const lang of ['en', 'ml'] as const) {
    test(`"get down", the bite gauge and the lorry's height stand clear, ${size.width} ${lang}`, async ({ page }) => {
      await page.setViewportSize(size);
      const start = async (query: string) => {
        await open(page, lang, query);
        await page.locator('.title-screen .post .btn').nth(lang === 'ml' ? 1 : 0).click();
      };
      await start('&level=park.1');
      await expect(page.locator('.yard-walk')).toBeVisible();
      expect(await under(page, '.yard-walk')).toEqual([]);
      // The drills have a page of their own, with no title before it.
      await open(page, lang, '&drill');
      await page.locator('.screen-drills .row').first().click();
      await expect(page.locator('.drill-panel')).toBeVisible();
      expect(await under(page, '.drill-panel')).toEqual([]);
      await start('&level=lorry.7');
      await expect(page.locator('.own-height')).toContainText('3.0');
      expect(await under(page, '.own-height')).toEqual([]);
    });
  }
}

/** Each button of the title is the one a finger in its middle meets, and no two overlap. */
const blocked = (page: Page) =>
  page.locator('.title-screen button').evaluateAll((buttons) => {
    const boxes = buttons.map((button) => [button, button.getBoundingClientRect()] as const);
    return boxes.flatMap(([button, box]) => {
      const name = button.textContent || button.getAttribute('aria-label')!;
      if (!button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))) return [`${name} cannot be tapped`];
      // The signs lean, so their boxes may touch by a few pixels.
      const over = boxes.some(([other, two]) => other !== button && Math.min(box.right, two.right) - Math.max(box.left, two.left) > 6 && Math.min(box.bottom, two.bottom) - Math.max(box.top, two.top) > 6);
      return over ? [`${name} overlaps`] : [];
    });
  });

for (const size of SIZES) {
  for (const lang of ['en', 'ml'] as const) {
    test(`every sign can be tapped with the install offer showing, ${size.width} ${lang}`, async ({ page }) => {
      await page.setViewportSize(size);
      await open(page, lang);
      await page.evaluate(() => dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: () => Promise.resolve() })));
      await expect(page.locator('.app-offers .btn')).toBeVisible();
      expect(await blocked(page)).toEqual([]);
    });
  }
}
