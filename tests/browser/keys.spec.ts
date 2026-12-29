/** A player at a keyboard, with no pointer at all. */
import { expect, type Page, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 720 } });

interface Player {
  speed: number;
  selector: string;
}

const player = (page: Page) => page.evaluate(() => (window as unknown as { session: { run: { world: { player: Player } } } }).session.run.world.player);
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });

async function holdUntil(page: Page, key: string, done: (player: Player) => boolean): Promise<void> {
  await page.keyboard.down(key);
  await expect.poll(async () => done(await player(page)), { timeout: 20_000 }).toBe(true);
  await page.keyboard.up(key);
}

test('from the title to a paused car in reverse and back', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?test');
  const english = page.getByRole('button', { name: 'English' });
  await expect(english).toBeVisible();
  for (let i = 0; i < 6 && !(await english.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press('ArrowDown');
  await expect(english).toBeFocused();
  await page.keyboard.press('Enter');
  // The car, automatic, has the focus.
  await page.keyboard.press('Enter');
  await expect(page.locator('canvas#view')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await expect(page.locator('.hud-hint .long')).toHaveText('W goes, S brakes, A and D steer.');
  await shot(page, 'first-drive');
  expect(await covered(page)).toEqual([]);

  await holdUntil(page, 'KeyW', (p) => p.speed > 2);
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(200);
  expect((await player(page)).selector).toBe('D');
  await holdUntil(page, 'KeyS', (p) => p.speed === 0);
  await page.keyboard.press('KeyR');
  await expect.poll(async () => (await player(page)).selector).toBe('R');
  await holdUntil(page, 'KeyW', (p) => p.speed < -0.5);
  await holdUntil(page, 'KeyS', (p) => p.speed === 0);
  await shot(page, 'reversing');

  await page.keyboard.press('KeyP');
  const pause = page.locator('dialog.screen-pause');
  await expect(pause).toBeVisible();
  await expect(pause.locator('.keys tr', { hasText: 'Reverse' }).locator('td')).toHaveText('R');
  await expect(pause.getByRole('button', { name: 'Resume' })).toBeFocused();
  await shot(page, 'paused');
  await page.keyboard.press('ArrowDown');
  await expect(pause.getByRole('button', { name: 'Restart scene' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(pause).toBeHidden();

  await page.keyboard.press('KeyR');
  await expect.poll(async () => (await player(page)).selector).toBe('D');
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  await page.keyboard.press('KeyP');
  await expect(pause).toBeHidden();
  expect(errors).toEqual([]);
});

/** Buttons that cover each other, the speed or the hint. */
const covered = (page: Page) =>
  page.evaluate(() => {
    const parts = [...document.querySelectorAll<HTMLElement>('.hud .control:not(.control-steer), .hud .pad, .hud-speed, .hud-hint')]
      .filter((element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    return parts.flatMap((a, index) => {
      const one = a.getBoundingClientRect();
      return parts.slice(index + 1).filter((b) => {
        const two = b.getBoundingClientRect();
        return Math.min(one.right, two.right) - Math.max(one.left, two.left) > 0.5 &&
          Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > 0.5;
      }).map((b) => `${a.className} / ${b.className}`);
    });
  });

const VEHICLES = [
  ['car', ''],
  ['car-gears', 'gearbox=manual'],
  ['scooter', 'ride=scooter&brakes=split'],
  ['motorcycle', 'ride=motorcycle&gears=manual'],
  ['auto-gears', 'ride=auto&gears=manual'],
] as const;

for (const [name, query] of VEHICLES) {
  test(`letters and key list: ${name}`, async ({ page }) => {
    const manual = name === 'car-gears';
    await page.addInitScript((gearbox) => localStorage.setItem('driveaashan.save', JSON.stringify({
      v: 1, settings: { gearbox }, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0,
    })), manual ? 'manual' : 'auto');
    await page.goto(`/?test&${manual ? '' : query}`);
    // A first visit starts at the title; the language under the focus drives.
    await page.getByRole('button', { name: 'English' }).press('Enter');
    const asked = page.locator('.screen-ask .row').nth(manual ? 1 : 0);
    if (await asked.isVisible()) await asked.press('Enter');
    await expect(page.locator('canvas#view')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
    await page.keyboard.press('KeyB');
    await page.waitForTimeout(500);
    await shot(page, `hud-${name}`);
    expect(await covered(page)).toEqual([]);
    await page.keyboard.press('KeyP');
    await expect(page.locator('dialog.screen-pause .keys')).toBeVisible();
    await shot(page, `keys-${name}`);
  });
}
