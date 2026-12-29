/** A new player is asked once what they drive, and starts on that vehicle's own first lesson. */
import { expect, type Page, test } from '@playwright/test';

const level = (page: Page) => page.evaluate('window.session.run.world.level.id');
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });
const ready = (page: Page) => expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });

/** Rows of the open screen that are not wholly in view. */
const hidden = (page: Page, rows: string) =>
  page.evaluate((selector) => {
    return [...document.querySelectorAll<HTMLElement>(selector)].filter((row) => {
      const box = row.getBoundingClientRect();
      const body = row.closest('.screen-body')!.getBoundingClientRect();
      return box.top < body.top - 1 || box.bottom > body.bottom + 1 || row.scrollHeight > row.clientHeight + 1;
    }).map((row) => row.textContent);
  }, rows);

for (const [width, height, lang] of [[640, 360, 'മലയാളം'], [360, 640, 'English'], [844, 390, 'English']] as const) {
  test(`the question, More and the vehicle list at ${width}x${height} in ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/?test');
    await expect(page.locator('.title-screen')).toBeVisible();
    await shot(page, 'title');
    await page.getByRole('button', { name: lang }).click();
    await expect(page.locator('.screen-ask .row')).toHaveCount(7);
    await shot(page, 'ask');
    expect(await hidden(page, '.screen-ask .row')).toEqual([]);
    await page.locator('.screen-ask .row').nth(5).click();
    await ready(page);
    await expect.poll(() => level(page)).toBe('bus.1');
    await page.reload();
    await page.locator('.title-screen .post .btn').nth(1).click();
    await page.locator('.route-map .stop').first().waitFor();
    await shot(page, 'map-bus');
    await page.locator('.map-more').click();
    await shot(page, 'more');
    await expect(page.locator('.screen-more .row')).toHaveCount(3);
    expect(await hidden(page, '.screen-more .row')).toEqual([]);
    await page.keyboard.press('Escape');
    await page.locator('.route-map .vehicle').click();
    await shot(page, 'vehicles');
    await expect(page.locator('.screen-vehicles .row:not([aria-disabled])')).not.toHaveCount(0);
  });
}

test('the car without gears is one tap, and the scene waiting is the one driven', async ({ page }) => {
  await page.goto('/?test');
  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('.screen-ask .row').first().click();
  await ready(page);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await level(page)).toBe('warmup');
  await expect(page.locator('.hud .control-clutch')).toBeHidden();
});

test('the car with gears gets a clutch on its first drive', async ({ page }) => {
  await page.goto('/?test');
  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('.screen-ask .row').nth(1).click();
  await ready(page);
  await expect(page.locator('.hud .control-clutch')).toBeVisible();
});

test('every part of More is in view', async ({ page }) => {
  // Set before the game starts: a running page writes its own save over it as it is left.
  await page.addInitScript(() => localStorage.setItem('driveaashan.save', JSON.stringify({
    v: 2, lang: 'ml', settings: {}, stars: { '1.1': 3, '1.4': 3 }, seenVariants: {}, finishedScenes: {}, tripLeg: 0, glovebox: {}, seenCards: [],
  })));
  for (const [width, height] of [[640, 360], [360, 640], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/?test');
    await page.locator('.title-screen .post .btn').nth(1).click();
    await page.locator('.route-map .stop').first().waitFor();
    await shot(page, `map-${width}`);
    await page.locator('.map-more').click();
    await expect(page.locator('.screen-more .row')).toHaveCount(6);
    await shot(page, `more-full-${width}`);
    expect(await hidden(page, '.screen-more .row')).toEqual([]);
  }
});

test('the text size choice grows the menus, and every row of More stays in view', async ({ page }) => {
  await page.goto('/?test');
  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('.screen-ask .row').nth(5).click();
  await ready(page);
  await page.goto('/?test');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('.screen-settings label', { hasText: 'Large' }).filter({ hasNotText: 'controls' }).click();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('18px');
  // Malayalam takes the most room.
  await page.locator('.screen-settings label', { hasText: 'മലയാളം' }).click();
  for (const [width, height] of [[360, 640], [640, 360]] as const) {
    await page.setViewportSize({ width, height });
    await page.reload();
    await page.locator('.title-screen .post .btn').nth(1).click();
    await page.locator('.route-map .stop').first().waitFor();
    expect(await page.evaluate(() => {
      const more = document.querySelector('.map-more')!.getBoundingClientRect();
      return [...document.querySelectorAll('.route-map .stop .tag > span')].filter((name) => {
        const box = name.getBoundingClientRect();
        return box.left < more.right && box.right > more.left && box.top < more.bottom && box.bottom > more.top;
      }).map((name) => name.textContent);
    })).toEqual([]);
    await page.locator('.map-more').click();
    // A bus driver gets a car on the busy road, which opens after level 1.4.
    await expect(page.locator('.screen-more .row')).toHaveCount(3);
    await shot(page, `more-large-${width}`);
    expect(await hidden(page, '.screen-more .row')).toEqual([]);
  }
});

test('the busy road card tells a lorry driver that it is by car', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('driveaashan.save', JSON.stringify({
    v: 2, lang: 'en', settings: { vehicle: 'lorry' }, stars: { '1.1': 3, '1.4': 3 }, seenVariants: {}, finishedScenes: {}, tripLeg: 0, glovebox: {}, seenCards: [],
  })));
  await page.goto('/?test');
  await page.locator('.title-screen .post .btn').nth(1).click();
  await page.locator('.map-more').click();
  await expect(page.locator('.screen-more .row', { hasText: 'Busy road' })).toContainText('not your bus or lorry');
});
