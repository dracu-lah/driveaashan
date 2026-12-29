/** Backing up on a phone: the car is taken into reverse and out again by touch alone. */
import { type CDPSession, expect, type Page, test } from '@playwright/test';

test.use({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });

const player = (page: Page) =>
  page.evaluate(() => (window as unknown as { session: { run: { world: { player: { speed: number; selector: string } } } } }).session.run.world.player);

async function open(page: Page, gearbox: 'auto' | 'manual') {
  await page.addInitScript((box) => localStorage.setItem('driveaashan.save', JSON.stringify({
    v: 1, lang: 'en', settings: { gearbox: box }, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0,
  })), gearbox);
  await page.goto('/?test&level=park.1');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 60_000 });
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const down = new Map<string, { id: number; x: number; y: number }>();
  let next = 0;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points = [...down.values()]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const press = async (control: string): Promise<void> => {
    const box = (await page.locator(`.hud .control-${control}`).boundingBox())!;
    down.set(control, { id: next++, x: box.x + box.width / 2, y: box.y + box.height / 2 });
    await send('touchStart');
  };
  const lift = async (control: string): Promise<void> => {
    const point = down.get(control)!;
    down.delete(control);
    await send('touchEnd', [point]);
  };
  const slide = async (control: string, dy: number): Promise<void> => {
    down.get(control)!.y += dy;
    await send('touchMove');
  };
  return { press, lift, slide };
}

test('the automatic backs on the gear button, and says why it will not on the move', async ({ page }) => {
  const touch = await open(page, 'auto');
  const gear = page.locator('.hud .control-gear');
  await expect(gear.locator('.gear-letter[data-on]')).toHaveText('D');
  await touch.press('gear');
  await touch.lift('gear');
  await expect(gear.locator('.gear-letter[data-on]')).toHaveText('R');
  await touch.press('accelerator');
  await expect.poll(async () => (await player(page)).speed, { timeout: 30_000 }).toBeLessThan(-0.3);
  await touch.lift('accelerator');
  await touch.press('brake');
  await expect.poll(async () => Math.abs((await player(page)).speed), { timeout: 30_000 }).toBeLessThan(0.05);
  await touch.lift('brake');
  await touch.press('gear');
  await touch.lift('gear');
  await expect.poll(async () => (await player(page)).selector).toBe('D');
  await touch.press('accelerator');
  await expect.poll(async () => (await player(page)).speed, { timeout: 30_000 }).toBeGreaterThan(1);
  await touch.press('gear');
  await touch.lift('gear');
  await expect(page.locator('.hud-hint')).toContainText('Stop first');
  expect((await player(page)).selector).toBe('D');
});

test('the car with gears backs with R below N on the knob', async ({ page }) => {
  const touch = await open(page, 'manual');
  const knob = page.locator('.hud .control-gearKnob');
  await expect(knob).toContainText('\u25BC R');
  // Slid to the bite, the clutch stays there; a new press puts it down again.
  await touch.press('clutch');
  await touch.press('gearKnob');
  await touch.slide('gearKnob', 40);
  await touch.lift('gearKnob');
  await expect(knob.locator('.gear-letter')).toHaveText('R');
  await touch.press('accelerator');
  await touch.slide('clutch', -90);
  await expect.poll(async () => (await player(page)).speed, { timeout: 30_000 }).toBeLessThan(-0.3);
  await touch.lift('clutch');
  await touch.lift('accelerator');
  await touch.press('clutch');
  await touch.press('brake');
  await expect.poll(async () => Math.abs((await player(page)).speed), { timeout: 30_000 }).toBeLessThan(0.05);
  await touch.press('gearKnob');
  await touch.slide('gearKnob', -40);
  await touch.lift('gearKnob');
  await expect(knob.locator('.gear-letter')).toHaveText('N');
});
