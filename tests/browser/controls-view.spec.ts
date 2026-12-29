import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { createControlsView } from '../../src/render/player/controlsView.ts';
import { CAR_CONTROL } from '../../src/sim/vehicle/index.ts';
import { coachPose } from '../../src/sim/vehicle/coach.ts';
import { createShift, scriptSeconds } from '../../src/sim/vehicle/shift.ts';

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/controls-view.html`;
});

test.afterAll(() => server.close());

async function open(page: Page, query = ''): Promise<void> {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 744, height: 700 });
  await page.goto(`${url}${query}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  expect(errors).toEqual([]);
}

const FRAMES = ['rest', 'clutchIn', 'gear', 'clutchOut', 'brake'];

test('five poses differ at 168 x 104 and stay cheap', async ({ page }) => {
  await open(page);
  await page.screenshot({ path: test.info().outputPath('sheet.png') });
  const pictures: string[] = [];
  for (const [i, name] of FRAMES.entries()) {
    const clip = { x: 8 + (i % 3) * 184, y: 8 + Math.floor(i / 3) * 128, width: 168, height: 104 };
    pictures.push((await page.screenshot({ path: test.info().outputPath(`${name}.png`), clip })).toString('base64'));
  }
  expect(new Set(pictures).size).toBe(FRAMES.length);
  const cost = await page.evaluate(() => (window as unknown as { cost: Record<string, { triangles: number; calls: number }> }).cost);
  console.log(JSON.stringify(cost));
  for (const [name, { triangles, calls }] of Object.entries(cost)) {
    expect(triangles, name).toBeLessThanOrEqual(1500);
    expect(calls, name).toBeLessThanOrEqual(4);
  }
});

test('every step of every change is drawn as coachPose says', () => {
  const view = createControlsView(CAR_CONTROL);
  const at = (name: string) => view.scene.getObjectByName(name)!.position;
  view.update(coachPose({ shift: createShift(), gear: 0, throttle: 0, brake: 0 }, CAR_CONTROL));
  const rest = { y: at('clutchPad').y, brake: at('brakePad').x, gas: at('gasPad').x, knob: at('knob').clone() };
  const travel = 33;

  for (const [kind, from, to] of [['moveOff', 0, 1], ['up', 1, 2], ['down', 3, 2], ['reverse', 0, -1], ['stop', 2, 0]] as const) {
    const { steps } = CAR_CONTROL.scripts[kind]!;
    const total = scriptSeconds({ steps });
    let done = 0;
    for (const step of steps) {
      if (!step.seconds) continue;
      const shift = { ...createShift(), kind, from, to, t: (done + step.seconds / 2) / total };
      done += step.seconds;
      const pose = coachPose({ shift, gear: from, throttle: 0.8, brake: 0 }, CAR_CONTROL);
      view.update(pose);
      const label = `${kind} ${step.part}`;
      expect((rest.y - at('clutchPad').y) / travel, label).toBeCloseTo(pose.clutch);
      const onBrake = pose.rightFoot.on === 'brake';
      expect((rest.y - at('brakePad').y) / travel, label).toBeCloseTo(onBrake ? pose.rightFoot.press : 0);
      expect((rest.y - at('gasPad').y) / travel, label).toBeCloseTo(onBrake ? 0 : pose.rightFoot.press);
      expect(at('rightFoot').x, label).toBe(onBrake ? rest.brake : rest.gas);
      expect((at('knob').x - rest.knob.x) / 18, label).toBeCloseTo(pose.lever.column - 1);
      expect((rest.knob.y - at('knob').y) / 24, label).toBeCloseTo(pose.lever.row - 1);
      if (pose.leftHand.on === 'gear') expect(at('palm'), label).toEqual(at('knob'));
      else expect(at('palm').x, label).not.toBe(at('knob').x);
    }
  }
});
