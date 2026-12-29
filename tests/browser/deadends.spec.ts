/** Screens that left the player with nothing to press, and a HUD that hid or misled. */
import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

// The HUD states are set on the UI test page, which only the dev server has.
let server: ViteDevServer;
let ui: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  ui = `${server.resolvedUrls!.local[0]}tests/browser/pages/ui.html`;
});

test.afterAll(() => server.close());

test.use({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });

const hide = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`${ui}?${query}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
}

const drive = (page: Page, patch: object) => page.evaluate((p) => (window as unknown as { drive(p: object): void }).drive(p), patch);

test('leaving the app on the title, the map or settings keeps their buttons', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('driveaashan.save', JSON.stringify({
    v: 1, lang: 'en', settings: {}, stars: { '1.1': 3 }, seenVariants: {}, finishedScenes: {}, tripLeg: 0,
  })));
  await page.goto('/?test');
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
  const stays = async (selector: string) => {
    await hide(page);
    await expect(page.locator(selector)).toBeVisible();
    await expect(page.locator('dialog.screen-pause')).toHaveCount(0);
  };
  await stays('.title-screen');
  await page.getByRole('button', { name: 'Route map' }).click();
  await stays('.route-map');
  await page.goto('/?test');
  await page.getByRole('button', { name: 'Settings' }).click();
  await stays('.screen-settings');
});

for (const width of [640, 740, 844]) {
  test(`"Carry on" stays with a side mirror open at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 360 });
    await open(page);
    await page.evaluate(() => (window as unknown as { ui: { hud: { look(t: string): void } } }).ui.hud.look('rightMirror'));
    await drive(page, { time: 0.1 });
    await drive(page, { offer: 'carryOn' });
    await expect(page.locator('.hud-offer')).toBeVisible();
  });
}

test('a manual with no gear in shows N', async ({ page }) => {
  await open(page, 'manual=1');
  await drive(page, { gear: 0, selector: 'D' });
  await expect(page.locator('.control-gearKnob .gear-letter')).toHaveText('N');
});

test('during a reveal only Pause stays', async ({ page }) => {
  await open(page, 'manual=1');
  await drive(page, { away: true, offer: 'carryOn' });
  await expect(page.locator('.hud .control:visible')).toHaveCount(1);
  await expect(page.locator('.hud-speed')).toBeHidden();
});

test('every pause choice is on screen at 640x360', async ({ page }) => {
  await open(page, 'screen=pause&lang=ml');
  // With a gear change to show again there is a fifth choice.
  await page.locator('.screen-pause .post .btn').last().evaluate((button) => button.after(button.cloneNode(true)));
  await expect(page.locator('.screen-pause .post .btn')).toHaveCount(5);
  for (const button of await page.locator('.screen-pause .post .btn').all()) await expect(button).toBeInViewport({ ratio: 1 });
});

for (const lang of ['en', 'ml']) {
  test(`"Carry on" stands under a long line, not on it, in ${lang}`, async ({ page }) => {
    await open(page, `lang=${lang}&long=1`);
    await drive(page, { hint: { key: 'level.1_6.limit' }, offer: 'carryOn' });
    const line = (await page.locator('.hud-hint').boundingBox())!;
    const offer = (await page.locator('.hud-offer').boundingBox())!;
    expect(offer.y).toBeGreaterThanOrEqual(line.y + line.height + 11);
    expect(offer.y + offer.height).toBeLessThanOrEqual(360);
  });
}
