import { expect, type Page, test } from '@playwright/test';
import { clashes, fingers, state } from './fixtures/hud.ts';

test.use({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });

const LAYOUTS = [
  { name: 'easy', query: 'ride=auto', pedals: ['brake', 'accelerator', 'handbrake', 'gear'] },
  { name: 'gears', query: 'ride=auto&gears=manual', pedals: ['brake', 'accelerator', 'handbrake', 'gear', 'clutch', 'gearKnob'] },
];

interface Ride {
  player: { speed: number; gear: number; lift: number };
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
      const shot = (step: string) => page.screenshot({ path: test.info().outputPath(`auto-${layout.name}-${lang}-${step}.png`) });
      for (const control of layout.pedals) await expect(page.locator(`.hud .control-${control}`)).toBeVisible();
      await expect(page.locator('.tip-gauge')).toBeVisible();
      await expect(page.locator('.hud .control-insideMirror, .hud .control-frontBrake, .hud .control-rearBrake')).toHaveCount(0);
      await shot('ready');
      expect(await clashes(page, '.coach-panel')).toEqual([]);

      const touch = fingers(page, await page.context().newCDPSession(page));
      const clutch = layout.pedals.includes('clutch');
      if (clutch) {
        await touch.press('clutch');
        await touch.press('gearKnob');
        await touch.slide('gearKnob', 0, -40);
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
      // m/s: the auto's first gear runs out near 10 km/h.
      await expect.poll(async () => (await state<Ride['player']>(page)).speed, { timeout: 15_000 }).toBeGreaterThan(clutch ? 2 : 3);
      await expect(page.locator('.coach-panel')).toHaveAttribute('data-shown', '');
      await shot('riding');
      await touch.lift('accelerator');

      await touch.press('steer');
      await touch.press('brake');
      await page.waitForTimeout(300);
      await shot('braking');
      expect(await clashes(page, '.coach-panel')).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test('keys, left hand and the driver view', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('driveaashan.save', JSON.stringify({
    v: 1, lang: 'en', settings: { leftHanded: true }, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0,
  })));
  const errors = await open(page, 'ride=auto', 'English');
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await state<Ride['player']>(page)).speed, { timeout: 15_000 }).toBeGreaterThan(4);
  await page.screenshot({ path: test.info().outputPath('left-handed.png') });
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: test.info().outputPath('driver.png') });
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: test.info().outputPath('outside.png') });
  await page.keyboard.up('KeyW');

  expect(errors).toEqual([]);
});
