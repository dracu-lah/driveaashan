import { expect, test, type Page } from '@playwright/test';
import { driveByTheLights } from './lights.ts';

const SIZE = { width: 844, height: 390 };
test.use({ viewport: SIZE, hasTouch: true });

interface Game {
  session: import('../../src/app/levelSession.ts').Session;
}

const read = <T>(page: Page, get: (game: Game['session']) => T): Promise<T> =>
  page.evaluate(`(${get})(window.session)`) as Promise<T>;
const phase = (page: Page) => read(page, (s) => s.phase);

/** Level 1.4 from the map of a player who opened every stop. */
async function start(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.addInitScript(() =>
    localStorage.setItem('driveaashan.save', JSON.stringify({ v: 2, lang: 'en', settings: {}, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0, opened: true })),
  );
  await page.goto('/?test');
  await page.getByRole('button', { name: 'Route map' }).click();
  await page.locator('.stop').nth(3).click();
  await page.getByRole('button', { name: 'Drive', exact: true }).click();
  await expect.poll(() => read(page, (s) => s.run.world.level.id), { timeout: 30_000 }).toBe('1.4');
  await ready(page);
  return errors;
}

/** The scene is loaded and the picture warm. */
async function ready(page: Page): Promise<void> {
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
}

/** A pass with nothing to say goes on into the next with no tap. */
async function rolledOn(page: Page): Promise<void> {
  await expect.poll(() => read(page, (s) => s.sceneIndex), { timeout: 20_000 }).toBe(1);
  // The old road stays on screen until the new one is drawn: never an empty sky.
  const colours = await page.evaluate(() => {
    const still = document.querySelector<HTMLCanvasElement>('canvas.still')!;
    if (still.hidden) return -1;
    const { data } = still.getContext('2d')!.getImageData(0, 0, still.width, still.height);
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 4 * 997) seen.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
    return seen.size;
  });
  // -1: the new scene was already drawn.
  expect(colours === -1 || colours > 3).toBe(true);
  await ready(page);
}

test('the first drive can be played by keyboard, and leads into level 1.1', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/?test');
  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('.screen-ask .row').first().click();
  await ready(page);
  expect(await phase(page)).toBe('ready');

  await driveByTheLights(page);
  await rolledOn(page);
  expect(await read(page, (s) => s.run.world.level.id)).toBe('1.1');
});

test('the guided pass can be played by keyboard', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await start(page);
  expect(await phase(page)).toBe('ready');
  expect(await read(page, (s) => s.run.pass.id)).toBe('A');
  // Too fast into the bend: freeze, card, try again.
  await page.keyboard.down('KeyW');
  await expect(page.locator('.screen-rewind')).toBeVisible({ timeout: 60_000 });
  await page.keyboard.up('KeyW');
  await expect(page.locator('.screen-rewind .explain')).not.toBeEmpty();
  await expect(page.locator('.screen-rewind')).toContainText('km/h');
  await page.getByRole('button', { name: 'Try again' }).click({ timeout: 10_000 });
  await expect(page.locator('.screen-rewind')).toBeHidden();
  expect(await phase(page)).toBe('ready');
  expect(await read(page, (s) => s.run.world.attempt)).toBe(2);
  expect(errors).toEqual([]);
});

test('touch pedals drive the car and pause holds it', async ({ page }) => {
  const errors = await start(page);
  const touch = await page.context().newCDPSession(page);
  const go = (await page.locator('.control-accelerator').boundingBox())!;
  const at = { x: go.x + go.width / 2, y: go.y + go.height / 2 };
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  await expect.poll(() => read(page, (s) => s.run.world.player.speed), { timeout: 20_000 }).toBeGreaterThan(2);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  await page.locator('.control-pause').click();
  await expect(page.locator('.screen-pause')).toBeVisible();
  const time = await read(page, (s) => s.run.world.time);
  await page.waitForTimeout(400);
  expect(await read(page, (s) => s.run.world.time)).toBe(time);
  await page.keyboard.press('Escape');
  await expect(page.locator('.screen-pause')).toBeHidden();
  await expect.poll(() => read(page, (s) => s.run.world.time)).toBeGreaterThan(time);
  expect(errors).toEqual([]);
});
