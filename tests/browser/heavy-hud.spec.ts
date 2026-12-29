import { expect, type Page, test } from '@playwright/test';
import { clashes, fingers, state } from './fixtures/hud.ts';

test.setTimeout(90_000);
test.use({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });

const RIDES = [
  { name: 'bus', query: 'ride=bus' },
  { name: 'lorry', query: 'ride=lorry' },
  { name: 'bus-gears', query: 'ride=bus&gears=manual' },
];

interface Player {
  speed: number;
  gear: number;
  selector: string;
  door: string;
  holdSpeed: boolean;
}

async function open(page: Page, query: string, lang: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`/?test&${query}`);
  await page.getByRole('button', { name: lang }).click();
  await expect(page.locator('canvas#view')).toHaveAttribute('data-ready', 'true');
  return errors;
}

for (const ride of RIDES) {
  for (const [lang, name] of [['en', 'English'], ['ml', 'മലയാളം']] as const) {
    test(`${ride.name} in ${lang}`, async ({ page }) => {
      const errors = await open(page, ride.query, name);
      const shot = (step: string) => page.screenshot({ path: test.info().outputPath(`${ride.name}-${lang}-${step}.png`) });
      const manual = ride.name === 'bus-gears';
      const control = (id: string) => page.locator(`.hud .control-${id}`);
      const touch = fingers(page, await page.context().newCDPSession(page));

      // A lorry carries no passengers, so it has no door button.
      const bus = ride.name.startsWith('bus');
      await expect(control('door')).toHaveCount(bus ? 1 : 0);
      await expect(control('holdSpeed')).toBeHidden();
      await expect(page.locator('.air-gauge')).toContainText('8.0');
      await expect(page.locator('.hud .control-insideMirror, .hud .control-lookLeft')).toHaveCount(0);
      await shot('standing');
      expect(await clashes(page, '.hud .mirror-frame[data-open]')).toEqual([]);

      if (bus) {
        await touch.tap('door');
        await expect.poll(async () => (await state<Player>(page)).door).toBe('open');
        await shot('door-open');
        expect(await clashes(page, '.hud .mirror-frame[data-open]')).toEqual([]);
        await touch.tap('door');
        await expect.poll(async () => (await state<Player>(page)).door).toBe('closed');
      }

      if (manual) {
        await touch.press('clutch');
        await touch.press('gearKnob');
        await touch.slide('gearKnob', 0, -40);
        await touch.lift('gearKnob');
        await expect.poll(async () => (await state<Player>(page)).gear).toBe(1);
      } else {
        await touch.tap('gear');
        await expect.poll(async () => (await state<Player>(page)).selector).toBe('R');
        await page.waitForTimeout(400);
        await shot('reverse');
        expect(await clashes(page, '.hud .mirror-frame[data-open]')).toEqual([]);
        await touch.tap('gear');
        await expect.poll(async () => (await state<Player>(page)).selector).toBe('D');
      }
      await touch.press('accelerator');
      if (manual) {
        await touch.slide('clutch', 0, -90);
        await page.waitForTimeout(2000);
        await touch.slide('clutch', 0, -100);
        await touch.lift('clutch');
      }
      await expect.poll(async () => (await state<Player>(page)).speed, { timeout: 30_000 }).toBeGreaterThan(1.5);
      await expect(control('door')).toBeHidden();
      await expect(control('gear')).toBeHidden();
      await touch.lift('accelerator');

      // With the steering thumb down, so it is the second finger.
      await touch.press('steer');
      await touch.tap('holdSpeed');
      await expect.poll(async () => (await state<Player>(page)).holdSpeed).toBe(true);
      await expect(control('holdSpeed')).toHaveAttribute('aria-pressed', 'true');
      await shot('holding');
      expect(await clashes(page, '.hud .mirror-frame[data-open]')).toEqual([]);
      await touch.lift('steer');

      for (const mirror of ['leftMirror', 'rightMirror']) {
        await touch.tap(mirror);
        await page.waitForTimeout(500);
        await shot(mirror);
        expect(await clashes(page, '.hud .mirror-frame[data-open]')).toEqual([]);
        await touch.tap(mirror);
        await page.waitForTimeout(300);
      }
      await touch.press('brake');
      await page.waitForTimeout(800);
      expect(await clashes(page, '.hud .mirror-frame[data-open]')).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test('keys, left hand, low air and the driver view', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('driveaashan.save', JSON.stringify({
    v: 1, lang: 'en', settings: { leftHanded: true }, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0,
  })));
  const errors = await open(page, 'ride=bus', 'English');
  const shot = (step: string) => page.screenshot({ path: test.info().outputPath(`${step}.png`) });
  await page.keyboard.press('KeyO');
  await expect.poll(async () => (await state<Player>(page)).door).toBe('open');
  await page.keyboard.press('KeyO');
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await state<Player>(page)).speed, { timeout: 30_000 }).toBeGreaterThan(3);
  await page.keyboard.press('KeyL');
  await expect.poll(async () => (await state<Player>(page)).holdSpeed).toBe(true);
  // The hold keeps this speed. More of it would take the bus past its stop box before the braking below.
  await page.keyboard.up('KeyW');
  await shot('left-handed');
  expect(await clashes(page, '.hud .mirror-frame[data-open]')).toEqual([]);
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(1500);
  await shot('driver');
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(600);
  await shot('driver-mirror');
  // Standing first: rolling on past the box would start the part again.
  await page.keyboard.down('KeyS');
  await expect.poll(async () => (await state<Player>(page)).speed, { timeout: 15_000 }).toBeLessThan(0.1);
  await page.keyboard.up('KeyS');
  await page.waitForTimeout(450);
  for (let press = 0; press < 10; press++) {
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(200);
    await page.keyboard.up('KeyS');
    // The key's pedal takes 0.3 s to come up.
    await page.waitForTimeout(450);
  }
  await expect(page.locator('.air-gauge')).toHaveAttribute('data-state', 'low');
  await shot('low-air');
  expect(await clashes(page, '.hud .mirror-frame[data-open]')).toEqual([]);
  expect(errors).toEqual([]);
});
