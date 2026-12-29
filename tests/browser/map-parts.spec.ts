/** The parts of the game and the vehicle list behind the route map, in the built game. */
import { expect, type Page, test } from '@playwright/test';
import { button, level, ready, shot, visit } from './fixtures/map.ts';

test('a new player sees one amber button and two parts in More; a skipper opens every stop', async ({ page }) => {
  await visit(page, {});
  await button(page, 'Route map').click();
  await expect(page.locator('.stop.next')).toHaveCount(1);
  await expect(page.locator('.stop.locked')).toHaveCount(5);
  await button(page, 'More').click();
  await expect(page.locator('.screen-more .row strong')).toHaveText(['Parking', 'Spot the danger', 'Train with friends']);
  await page.keyboard.press('Escape');
  await expect(page.locator('.route-map .vehicle')).toHaveCount(1);
  await page.locator('.stop.locked').first().click();
  await expect(page.getByText('Finish level 1 first.')).toBeVisible();
  await button(page, 'Open all stops').click();
  await expect(page.locator('.stop.locked')).toHaveCount(0);
  await button(page, 'More').click();
  await expect(page.locator('.screen-more .row strong')).toHaveText(['Clutch and hill practice', 'Busy road', 'Sayippu drives, you brake', 'Parking', 'Spot the danger', 'Train with friends']);
  // The questions close back to the map.
  await button(page, /^Train with friends/).click();
  await page.locator('.screen-actions .btn', { hasText: 'Back' }).click();
  await expect(page.locator('.route-map')).toBeVisible();
});

test('Continue drives the next level, and the keyboard reaches parking', async ({ page }) => {
  test.setTimeout(90_000);
  await visit(page, { '1.1': 1 });
  await expect(button(page, 'Continue')).toBeFocused();
  await page.keyboard.press('Enter');
  await ready(page);
  expect(await level(page)).toBe('1.2');
  await page.keyboard.press('Escape');
  await button(page, 'Map').click();
  await button(page, 'More').press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(button(page, /^Parking/)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect.poll(() => level(page), { timeout: 30_000 }).toBe('park.1');
});

test('settings open from the map and come back to it in the new language', async ({ page }) => {
  await visit(page, {});
  await button(page, 'Route map').click();
  await button(page, 'Settings').click();
  await page.locator('input[name=lang][value=ml]').check({ force: true });
  await page.locator('.screen-actions .btn.primary').click();
  await expect(page.locator('.route-map')).toBeVisible();
  await expect(page.locator('.route-map .strip')).toContainText('ഭൂപടമല്ല');
});

test('the larger car and a scooter come from the vehicle list', async ({ page }) => {
  test.setTimeout(90_000);
  await visit(page, { '1.1': 1, '1.2': 1, '1.3': 1 });
  await button(page, 'Route map').click();
  await page.locator('.route-map .vehicle').click();
  await button(page, /^Larger car/).click();
  await expect(page.locator('.route-map .vehicle')).toContainText('Larger car');
  await page.locator('.stop.next').click();
  await button(page, 'Drive').click();
  await ready(page);
  expect(await page.evaluate('window.session.run.world.config.vehicle')).toBe('larger');
  await page.keyboard.press('Escape');
  await button(page, 'Map').click();
  await page.locator('.route-map .vehicle').click();
  await button(page, /^Scooter/).click();
  await page.locator('.route-map .vehicle').click();
  await button(page, /^Free ride/).click();
  await expect.poll(() => page.evaluate('window.session.run.world.config.vehicle')).toBe('scooter');
});

test('a scooter shows its own three levels and a free ride, and is remembered', async ({ page }) => {
  test.setTimeout(90_000);
  await visit(page, { '1.1': 1, '2w.1': 2 });
  await button(page, 'Route map').click();
  await page.locator('.route-map .vehicle').click();
  await button(page, /^Scooter/).click();
  await expect(page.locator('.stop')).toHaveCount(3);
  await expect(page.locator('.stop.next')).toContainText('2');
  await page.reload();
  await ready(page);
  await button(page, 'Continue').click();
  await ready(page);
  expect(await level(page)).toBe('2w.2');
  expect(await page.evaluate('window.session.run.world.config.vehicle')).toBe('scooter');
  await page.keyboard.press('Escape');
  await button(page, 'Map').click();
  await page.locator('.route-map .vehicle').click();
  await button(page, /^Free ride/).click();
  await ready(page);
  expect(await level(page)).toBe('warmup');
});

test('erasing asks first, then removes stars and settings but not the language', async ({ page }) => {
  await visit(page, { '1.1': 3 }, 'en');
  await page.evaluate(() => localStorage.setItem('another-app', 'kept'));
  await button(page, 'Settings').click();
  await page.getByRole('switch', { name: 'Left-handed layout' }).or(page.getByRole('checkbox', { name: 'Left-handed layout' })).check({ force: true });
  await button(page, 'Erase progress').click();
  await expect(page.getByRole('alert')).toContainText('cannot be undone');
  await expect(button(page, 'Keep them')).toBeFocused();
  await button(page, 'Keep them').click();
  await expect(button(page, 'Yes, erase my progress')).toHaveCount(0);
  await button(page, 'Erase progress').click();
  await Promise.all([page.waitForEvent('load'), button(page, 'Yes, erase my progress').click()]);
  await ready(page);
  const kept = await page.evaluate(() => ({ save: JSON.parse(localStorage.getItem('driveaashan.save')!), other: localStorage.getItem('another-app') }));
  expect(kept.save.stars).toEqual({});
  expect(kept.save.settings.leftHanded).toBe(false);
  expect(kept.save.lang).toBe('en');
  expect(kept.other).toBe('kept');
});

test('privacy opens a short text', async ({ page }) => {
  await visit(page, {});
  await button(page, 'Settings').click();
  await button(page, 'Privacy').click();
  await expect(page.locator('.screen-privacy')).toContainText('No account');
  await page.locator('.screen-privacy .btn').click();
  await expect(page.locator('.screen-privacy')).toHaveCount(0);
  await expect(page.locator('.screen-settings')).toBeVisible();
});

test('a save from a newer version is said on the title', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('driveaashan.save', JSON.stringify({ v: 99 })));
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('newer version');
});

const autoDrive = async (page: Page, at: number) => {
  await button(page, 'Route map').click();
  await page.locator('.route-map .stop').nth(at).click();
  await button(page, 'Drive').click();
};

test('the auto is chosen, shows its own levels and drives them', async ({ page }) => {
  test.setTimeout(260_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await visit(page, { '1.1': 3, 'auto.1': 1, 'auto.2': 1, 'auto.3': 1, 'auto.4': 1, 'auto.5': 1, 'auto.6': 1 });
  await button(page, 'Route map').click();
  await page.locator('.route-map .vehicle').click();
  await shot(page, 'auto-list');
  await button(page, /Auto-rickshaw/).click();
  await expect(page.locator('.route-map .stop')).toHaveCount(7);
  await shot(page, 'auto-map');
  for (const [at, id] of ['auto.1', 'auto.2', 'auto.3', 'auto.4', 'auto.5', 'auto.6', 'auto.7'].entries()) {
    await page.goto('/?test');
    await ready(page);
    await autoDrive(page, at);
    await expect.poll(() => level(page), { timeout: 30_000 }).toBe(id);
    await ready(page);
    await page.waitForTimeout(1500);
    await shot(page, id);
  }
});

test.describe('offline copy off', () => {
  // The service worker would answer before the route below.
  test.use({ serviceWorkers: 'block' });

  test('a vehicle file that does not load leaves the player on the map', async ({ page }) => {
    await page.route(/\/auto-[\w-]+\.js$/, (route) => route.abort());
    await visit(page, { '1.1': 3 });
    await button(page, 'Route map').click();
    await page.locator('.route-map .vehicle').click();
    await button(page, /Auto-rickshaw/).click();
    const aborted = page.waitForEvent('requestfailed');
    await page.locator('.route-map .stop').first().click();
    await button(page, 'Drive').click();
    await aborted;
    await expect(page.locator('.route-map')).toBeVisible();
  });
});
