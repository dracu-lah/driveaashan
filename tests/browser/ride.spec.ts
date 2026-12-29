import { expect, type Page, test } from '@playwright/test';
import { clashes, fingers, state } from './fixtures/hud.ts';

test.use({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });

const LAYOUTS = [
  { name: 'scooter', query: 'ride=scooter', pedals: ['brake', 'accelerator'] },
  { name: 'scooter-split', query: 'ride=scooter&brakes=split', pedals: ['rearLever', 'frontBrake', 'accelerator'] },
  { name: 'motorcycle', query: 'ride=motorcycle', pedals: ['brake', 'accelerator'] },
  { name: 'motorcycle-clutch', query: 'ride=motorcycle&brakes=split&gears=manual', pedals: ['rearBrake', 'frontBrake', 'accelerator', 'clutch', 'gearKnob'] },
];

interface Ride {
  player: { speed: number; gear: number; clutch: number; stalled: boolean };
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

for (const layout of LAYOUTS) {
  for (const [lang, name] of [['en', 'English'], ['ml', 'മലയാളം']] as const) {
    test(`${layout.name} in ${lang}`, async ({ page }) => {
      const errors = await open(page, layout.query, name);
      const shot = (step: string) => page.screenshot({ path: test.info().outputPath(`${layout.name}-${lang}-${step}.png`) });
      for (const control of layout.pedals) await expect(page.locator(`.hud .control-${control}`)).toBeVisible();
      await expect(page.locator('.hud .control-handbrake, .hud .control-insideMirror, .hud .control-gear')).toHaveCount(0);
      await shot('ready');
      expect(await clashes(page, '.coach-panel')).toEqual([]);

      const touch = fingers(page, await page.context().newCDPSession(page));
      const clutch = layout.pedals.includes('clutch');
      if (clutch) {
        await touch.press('clutch');
        await touch.press('gearKnob');
        await touch.slide('gearKnob', 0, 40);
        await touch.lift('gearKnob');
        await expect.poll(async () => (await state<Ride['player']>(page)).gear).toBe(1);
      }
      await touch.press('accelerator');
      if (clutch) {
        await touch.slide('clutch', 0, -90);
        await page.waitForTimeout(1500);
        await touch.slide('clutch', 0, -100);
        await touch.lift('clutch');
      }
      await expect.poll(async () => (await state<Ride['player']>(page)).speed, { timeout: 15_000 }).toBeGreaterThan(3);
      await expect(page.locator('.coach-panel')).toHaveAttribute('data-shown', '');
      await shot('riding');
      await touch.lift('accelerator');

      const brakes = layout.pedals.filter((control) => control.endsWith('Brake') || control === 'brake' || control === 'rearLever');
      await touch.press('steer');
      for (const control of brakes) await touch.press(control);
      // Steering and both brakes at once: three thumbs.
      for (const control of brakes) await expect(page.locator(`.hud .control-${control}`)).toHaveAttribute('data-pressed', '');
      await page.waitForTimeout(300);
      await shot('braking');
      expect(await clashes(page, '.coach-panel')).toEqual([]);
      for (const control of brakes) await touch.lift(control);
      expect(errors).toEqual([]);
    });
  }
}

test('left handed, split brakes from the settings', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('driveaashan.save', JSON.stringify({
    v: 1, lang: 'en', settings: { leftHanded: true, splitBrakes: true, gearbox: 'manual' },
    stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0,
  })));
  const errors = await open(page, 'ride=motorcycle', 'English');
  for (const control of ['rearBrake', 'frontBrake', 'clutch', 'gearKnob']) await expect(page.locator(`.hud .control-${control}`)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('left-handed.png') });
  expect(await clashes(page, '.coach-panel')).toEqual([]);
  expect(errors).toEqual([]);
});

test('tilted and driver views, keys and left hand', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  const errors = await open(page, 'ride=motorcycle&gears=manual&brakes=split', 'English');
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.press('Digit1');
  await expect.poll(async () => (await state<Ride['player']>(page)).gear).toBe(1);
  await page.keyboard.down('KeyW');
  await page.keyboard.up('ShiftLeft');
  await expect.poll(async () => (await state<Ride['player']>(page)).speed, { timeout: 15_000 }).toBeGreaterThan(3);
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: test.info().outputPath('driver.png') });
  await page.keyboard.down('Space');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath('driver-braking.png') });
  expect(errors).toEqual([]);
});
