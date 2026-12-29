/** The title of a later visit, the route map and the first visit, in the built game. */
import { expect, test } from '@playwright/test';
import { button, coveredNames, faults, level, MAP, ready, shot, SIZES, visit } from './fixtures/map.ts';

for (const size of SIZES) {
  for (const lang of ['en', 'ml'] as const) {
    test(`title, map, parts and vehicles fit at ${size.width} in ${lang}`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize(size);
      await visit(page, { '1.1': 3, '1.2': 2, '1.3': 1 }, lang);
      await shot(page, `title-${lang}-${size.width}`);
      expect(await faults(page, '.title-screen .btn')).toEqual([]);
      await page.locator('.title-screen .btn').nth(1).click();
      await shot(page, `map-${lang}-${size.width}`);
      expect(await faults(page, MAP)).toEqual([]);
      await expect(page.locator('.stop.next')).toBeFocused();

      await page.locator('.map-more').click();
      await shot(page, `more-${lang}-${size.width}`);
      await page.keyboard.press('Escape');
      await page.locator('.route-map .vehicle').click();
      await shot(page, `vehicles-${lang}-${size.width}`);
      await page.keyboard.press('Escape');
      await page.locator('.stop').first().click();
      await shot(page, `stop-${lang}-${size.width}`);
      await page.keyboard.press('Escape');
      await page.locator('.stop').last().click();
      await shot(page, `locked-${lang}-${size.width}`);
    });
  }
}

const ROUTES = {
  car: ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6'],
  scooter: ['2w.1', '2w.2', '2w.3'],
  auto: [1, 2, 3, 4, 5, 6, 7].map((n) => `auto.${n}`),
  bus: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `bus.${n}`),
  lorry: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `lorry.${n}`),
};

for (const size of SIZES) {
  for (const lang of ['en', 'ml'] as const) {
    test(`no stop name is covered on any map at ${size.width} in ${lang}`, async ({ context }) => {
      test.setTimeout(150_000);
      for (const [vehicle, ids] of Object.entries(ROUTES)) {
        // Nothing driven, then every stop with its stars, which makes the names taller.
        for (const driven of [[], ids]) {
          // A fresh tab each time, so that the last one's save is already written.
          const page = await context.newPage();
          await page.setViewportSize(size);
          const stars = Object.fromEntries(['1.1', ...driven].map((id) => [id, 3]));
          await page.addInitScript(
            (record) => void localStorage.setItem('driveaashan.save', record),
            JSON.stringify({ v: 1, lang, settings: { vehicle }, opened: true, stars, seenVariants: {}, finishedScenes: {}, tripLeg: 0 }),
          );
          await page.goto('/?test');
          await ready(page);
          await page.locator('.title-screen .btn').nth(1).click();
          await expect(page.locator('.route-map .stop')).toHaveCount(ids.length);
          await shot(page, `${vehicle}-${driven.length ? 'done' : 'new'}-${lang}-${size.width}`);
          expect(await coveredNames(page), `${vehicle} ${driven.length}`).toEqual([]);
          await page.close();
        }
      }
    });
  }
}

test('a first visit starts level 1.1 with the stop at the tea cart', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/?test');
  await button(page, 'English').click();
  await page.locator('.screen-ask .row').first().click();
  await ready(page);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.hud')).toBeVisible();
  // The stop at the tea cart, which is 1.1's start.
  expect(await level(page)).toBe('warmup');
});

test('the map says nothing under a locked stone, and the chapter note is on the first card only', async ({ page }) => {
  await visit(page, { '1.1': 1 });
  await button(page, 'Route map').click();
  await expect(page.locator('.stop.locked small')).toHaveCount(0);
  await page.locator('.stop').first().click();
  await expect(page.getByText(/about judging danger/)).toBeVisible();
  await expect(page.locator('.screen-level')).toContainText('Star 2:');
  await page.keyboard.press('Escape');
  await page.locator('.stop').nth(1).click();
  await expect(page.getByText(/about judging danger/)).toHaveCount(0);
});

test('a saved trip is offered from its last leg, and the pause says it is saved', async ({ page }) => {
  test.setTimeout(90_000);
  const trip = [{ pass: 'leg1', finished: true, rewinds: 0, assisted: false, habits: [] }];
  await visit(page, { '1.1': 1, '1.2': 1, '1.3': 1, '1.4': 1, '1.5': 1 }, 'en', { trip });
  await button(page, 'Route map').click();
  await page.locator('.stop').nth(5).click();
  await expect(button(page, 'From the first part')).toBeVisible();
  expect(await faults(page, '.screen-level .btn')).toEqual([]);
  await shot(page, 'trip-card');
  await button(page, 'Continue').click();
  await expect.poll(() => page.evaluate('window.session.run.pass.id'), { timeout: 30_000 }).toBe('leg2');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Your place is saved.')).toBeVisible();
  await button(page, 'Map').click();
  await expect(page.locator('.stop.next')).toBeFocused();
  await page.locator('.stop').nth(5).click();
  await button(page, 'From the first part').click();
  await expect.poll(() => page.evaluate('window.session.run.pass.id'), { timeout: 30_000 }).toBe('leg1');
  await page.keyboard.press('Escape');
  await expect(page.locator('.screen-pause')).toBeVisible();
  await expect(page.getByText('Your place is saved.')).toHaveCount(0);
});

test('"Come back later" leaves its mark on the map and opens what follows', async ({ page }) => {
  test.setTimeout(150_000);
  await visit(page, { '1.1': 1 });
  await button(page, 'Continue').click();
  await expect.poll(() => level(page), { timeout: 30_000 }).toBe('1.2');
  await ready(page);
  // The offer comes with the third mistake and later; the event is the one its button sends.
  await page.keyboard.down('KeyW');
  await page.waitForFunction('window.session.phase === "card"', null, { timeout: 60_000 });
  await page.keyboard.up('KeyW');
  await page.evaluate('window.session.on({ type: "rewind", action: "later" })');
  await expect(page.locator('.route-map')).toBeVisible();
  await expect(page.locator('.stop').nth(1)).toContainText('Come back later');
  await expect(page.locator('.stop').nth(2)).not.toHaveClass(/locked/);
});

test.describe('slow and broken files', () => {
  test.use({ serviceWorkers: 'block' });
  const LEVEL = /\/1\.2-[\w-]+\.js$/;

  test('the first paint has the name and a road, then words', async ({ page }) => {
    await page.route(/\/main-[\w-]+\.js$/, async (route) => {
      await new Promise((done) => setTimeout(done, 2500));
      await route.continue();
    });
    await page.goto('/?test', { waitUntil: 'commit' });
    await expect(page.locator('#loading .logo-mark')).toBeVisible();
    await expect(page.locator('#loading .road-line')).toBeVisible();
    await expect(page.locator('#loading')).toContainText('Getting the road ready');
    await shot(page, 'loading');
    await ready(page);
    await expect(page.locator('#loading')).toBeHidden();
  });

  test('a file that does not come at the start offers another try', async ({ page }) => {
    await page.route(/\/warmup-[\w-]+\.js$/, (route) => route.abort());
    await page.goto('/?test');
    await expect(page.locator('#loading')).toContainText('The connection stopped.');
    await shot(page, 'loading-failed');
    await page.unroute(/\/warmup-[\w-]+\.js$/);
    await button(page, /Try again/).click();
    await ready(page);
    await expect(page.locator('#loading')).toBeHidden();
  });

  test('a level that does not come after a tap says so and offers a way on', async ({ page }) => {
    // Only the level itself: the map would fetch it too, so Continue is what is tapped.
    await page.route(LEVEL, (route) => route.abort());
    await visit(page, { '1.1': 1 });
    await button(page, 'Continue').click();
    await expect(page.locator('#loading')).toContainText('The connection stopped.');
    await shot(page, 'level-failed');
    await page.unroute(LEVEL);
    await button(page, 'Try again').click();
    // A browser may keep the failed file as failed, and then the next offer is a reload.
    const reload = button(page, 'Reload');
    await expect(reload.or(page.locator('canvas#view[data-ready]:visible')).first()).toBeVisible();
    if (await reload.isVisible()) {
      await reload.click();
      await ready(page);
      await button(page, 'Continue').click();
    }
    await expect.poll(() => level(page), { timeout: 30_000 }).toBe('1.2');
    await expect(page.locator('#loading')).toBeHidden();
  });

  test('a second tap during the wait starts no second drive', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await page.route(LEVEL, async (route) => {
      await held;
      await route.continue();
    });
    await visit(page, { '1.1': 1 });
    await button(page, 'Continue').dblclick();
    await expect(page.locator('#loading')).toContainText('Getting the road ready');
    await expect(page.locator('.title-screen')).toHaveCount(0);
    release();
    await expect.poll(() => level(page), { timeout: 30_000 }).toBe('1.2');
    await expect(page.locator('#loading')).toBeHidden();
  });
});
