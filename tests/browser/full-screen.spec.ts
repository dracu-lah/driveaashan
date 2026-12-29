/** A phone in a browser tab: full screen from the tap that starts playing, the button, and the card for a phone held upright. */
import { expect, type Page, test } from '@playwright/test';

const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });
const ready = (page: Page) => expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
const full = (page: Page) => page.evaluate(() => !!document.fullscreenElement);
/** Counts the simulation steps of the drive on screen from the first call. */
const steps = (page: Page) => page.evaluate(() => {
  const win = window as unknown as { session: { step(): void }; counted?: number };
  if (win.counted === undefined) {
    win.counted = 0;
    const { session } = win;
    const step = session.step.bind(session);
    session.step = () => void (win.counted!++, step());
  }
  return win.counted;
});

/** Parts of `selector` that are off the screen or under something else. */
const covered = (page: Page, selector: string) =>
  page.evaluate((all) => {
    return [...document.querySelectorAll<HTMLElement>(all)].filter((part) => {
      if (!part.getClientRects().length) return false;
      const box = part.getBoundingClientRect();
      if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) return true;
      return ![[0.5, 0.5], [0.2, 0.2], [0.8, 0.8], [0.2, 0.8], [0.8, 0.2]].every(([x, y]) =>
        part.contains(document.elementFromPoint(box.left + box.width * x!, box.top + box.height * y!)));
    }).map((part) => part.textContent || part.className);
  }, selector);

const returning = (page: Page, lang: string, settings: object = {}) =>
  page.addInitScript(([record]) => {
    if (!localStorage.getItem('driveaashan.save')) localStorage.setItem('driveaashan.save', record!);
  }, [JSON.stringify({ v: 2, lang, settings, stars: { '1.1': 3 }, seenVariants: {}, finishedScenes: {}, tripLeg: 0, glovebox: {}, seenCards: [] })]);

test.use({ hasTouch: true, isMobile: true });

for (const [width, height] of [[640, 360], [360, 640]] as const) {
  for (const lang of ['en', 'ml']) {
    test(`title, map, pause and settings at ${width}x${height} in ${lang}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await returning(page, lang, { screen: 'held' });
      await page.goto('/?test');
      await ready(page);
      await expect(page.locator('.title-screen .fullscreen-button')).toBeVisible();
      await shot(page, 'title');
      expect(await covered(page, '.title-screen :is(.gear-button, .post .btn, .logo, .consent)')).toEqual([]);
      expect(await full(page)).toBe(false);
      await page.locator('.title-screen .post .btn').nth(1).tap();
      await page.locator('.route-map .stop').first().waitFor();
      await shot(page, 'map');
      expect(await covered(page, '.route-map :is(header > *, .stop, .map-more)')).toEqual([]);
      await page.locator('.route-map .fullscreen-button').tap();
      await expect.poll(() => full(page)).toBe(true);
      expect(await covered(page, '.route-map header > *')).toEqual([]);
      await page.locator('.route-map .gear-button:not(.fullscreen-button)').tap();
      await expect(page.locator('input[name="screen"][value="held"]')).toBeChecked();
      await page.locator('input[name="screen"]').first().scrollIntoViewIfNeeded();
      await shot(page, 'settings');
      await page.locator('.screen-settings .screen-actions .btn').tap();
      await page.locator('.route-map .stop').first().tap();
      await page.locator('.screen-stop .btn.primary, dialog[open] .btn.primary').first().tap();
      await ready(page);
      await page.locator('.hud .hud-pause').tap();
      await expect(page.locator('.screen-pause .fullscreen-button')).toBeVisible();
      await shot(page, 'pause');
      expect(await covered(page, '.screen-pause :is(.fullscreen-button, .board, .post .btn)')).toEqual([]);
    });
  }
}

for (const lang of ['en', 'ml']) {
  test(`the turn card holds an upright drive until the phone is turned, in ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await returning(page, lang);
    // A window in full screen cannot be resized here, so this browser refuses it.
    await page.addInitScript(() => (Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('refused'))));
    await page.goto('/?test');
    await ready(page);
    await page.locator('.title-screen .post .btn').first().tap();
    await expect(page.locator('.screen-turn')).toBeVisible();
    await shot(page, 'turn');
    const at = await steps(page);
    await page.waitForTimeout(500);
    expect(await steps(page)).toBe(at);
    await page.setViewportSize({ width: 640, height: 360 });
    await expect(page.locator('.screen-turn')).toHaveCount(0);
    await expect.poll(() => steps(page)).toBeGreaterThan(at);
  });
}

test('"Play upright" chooses the setting, and it is not asked again', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await returning(page, 'en');
  await page.goto('/?test');
  await ready(page);
  await page.locator('.title-screen .post .btn').first().tap();
  await page.getByRole('button', { name: 'Play upright' }).tap();
  await expect.poll(() => steps(page)).toBeGreaterThan(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('driveaashan.save')!).settings.screen)).toBe('held');
  await page.reload();
  await page.locator('.title-screen .post .btn').first().tap();
  await ready(page);
  await expect.poll(() => steps(page)).toBeGreaterThan(0);
  await expect(page.locator('.screen-turn')).toHaveCount(0);
});

test('full screen from the tap that starts, back after a reload, and not forced once left', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await returning(page, 'en');
  await page.goto('/?test');
  await ready(page);
  await page.locator('.title-screen .post .btn').nth(3).tap();
  await page.waitForURL(/drill/);
  await page.locator('.screen').first().waitFor();
  expect(await full(page)).toBe(false);
  await page.locator('body').tap({ position: { x: 5, y: 5 } });
  await expect.poll(() => full(page)).toBe(true);
  await shot(page, 'drills-full');
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('driveaashan.save')!).settings.fullScreen)).toBe(false);
  await page.locator('body').tap({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(300);
  expect(await full(page)).toBe(false);
});

test('the turn card has a button into full screen for somebody who left it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await returning(page, 'en');
  await page.goto('/?test');
  await ready(page);
  await page.locator('.title-screen .post .btn').first().tap();
  await expect.poll(() => full(page)).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  const card = page.locator('.screen-turn');
  await card.getByRole('button', { name: 'Full screen' }).tap();
  await expect.poll(() => full(page)).toBe(true);
  // Nothing turned the screen here, so the card waits, with the other way out.
  await expect(card.getByRole('button', { name: 'Full screen' })).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Play upright' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('driveaashan.save')!).settings.fullScreen)).toBe(true);
});

test.describe('on a computer', () => {
  test.use({ hasTouch: false, isMobile: false });
  test('the button is there and nothing goes full screen by itself', async ({ page }) => {
    await returning(page, 'en');
    await page.goto('/?test');
    await ready(page);
    await expect(page.locator('.title-screen .fullscreen-button')).toHaveAttribute('aria-label', 'Full screen');
    await page.locator('.title-screen .post .btn').first().click();
    await expect.poll(() => steps(page)).toBeGreaterThan(0);
    expect(await full(page)).toBe(false);
  });
});
