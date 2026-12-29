import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { createControlsView } from '../../src/render/player/controlsView.ts';
import { makeRiddenTwoWheeler } from '../../src/render/traffic/twoWheelers.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';

interface Report {
  main: { calls: number; triangles: number };
  panel: { calls: number; triangles: number };
  player: { kmh: number; lean: number; footDown: boolean; gear: number; part: string | null };
}

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/two-wheelers.html`;
});

test.afterAll(() => server.close());

async function open(page: Page, query: string): Promise<void> {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto(`${url}?${query}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  expect(errors).toEqual([]);
}

const report = (page: Page) => page.evaluate(() => (window as unknown as { report: Report }).report);
const show = (page: Page, seconds: number) =>
  page.evaluate((t) => (window as unknown as { show: (t: number) => Report }).show(t), seconds);

for (const vehicle of ['motorcycle', 'scooter']) {
  test(`${vehicle}: the simulation moves the rider's view and the panel, within budget`, async ({ page }) => {
    await open(page, `vehicle=${vehicle}&t=0.6`);
    const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
    const seen: Record<string, Report> = {};
    for (const [name, t] of [['away', 0.6], ['riding', 5], ['bend', 8.5], ['braking', 10.2], ['stopped', 16]] as const) {
      seen[name] = name === 'away' ? await report(page) : await show(page, t);
      await shot(name);
    }
    console.log(vehicle, JSON.stringify(seen));
    expect(seen.riding!.player.kmh).toBeGreaterThan(15);
    expect(seen.stopped!.player.footDown).toBe(true);
    for (const [name, { main, panel }] of Object.entries(seen)) {
      expect(main.calls, name).toBeLessThan(45);
      expect(panel.calls, name).toBeLessThanOrEqual(4);
      expect(panel.triangles, name).toBeLessThanOrEqual(1500);
    }
  });

  test(`${vehicle}: tilted view and replay`, async ({ page }) => {
    for (const view of ['tilted', 'replay']) {
      for (const [name, t] of [['bend', 8.5], ['stopped', 16]] as const) {
        await open(page, `vehicle=${vehicle}&view=${view}&t=${t}&look=leftShoulder`);
        await page.screenshot({ path: test.info().outputPath(`${view}-${name}.png`) });
      }
    }
  });
}

test('reduced motion keeps the horizon level', async ({ page }) => {
  for (const motion of ['full', 'reduced']) {
    await open(page, `t=8.5&motion=${motion}`);
    await page.screenshot({ path: test.info().outputPath(`${motion}.png`) });
  }
});

test('models match the data and stand as black shapes', async ({ page }) => {
  await open(page, 'view=shapes');
  await page.screenshot({ path: test.info().outputPath('shapes.png') });
  const { sizes } = (await report(page)) as unknown as { sizes: Record<string, [number, number, number]> };
  for (const id of ['scooter', 'motorcycle'] as const) {
    const [width, height, length] = sizes[id]!;
    expect(width, `${id} width`).toBeCloseTo(VEHICLES[id].width, 1);
    expect(height, `${id} height`).toBeCloseTo(VEHICLES[id].height, 1);
    expect(length, `${id} length`).toBeCloseTo(VEHICLES[id].length, 1);
  }
});

test('the helmet is in every pose and a foot down swaps one leg', () => {
  const { model, update } = makeRiddenTwoWheeler('motorcycle');
  const pose = { x: 0, y: 0, z: 0, heading: 0, lean: 2, steer: 0.2, footDown: false };
  for (const footDown of [false, true]) {
    update({ ...pose, footDown }, 'rightShoulder');
    expect(model.getObjectByName('helmet')!.visible).toBe(true);
    expect(model.getObjectByName('legDown')!.visible).toBe(footDown);
    expect(model.getObjectByName('legUp')!.visible).toBe(!footDown);
    // Never drawn anywhere near flat.
    expect(Math.abs(model.children[0]!.rotation.z)).toBeLessThan(0.5);
  }
});

test('brakes, clutch, gear pedal and foot move the panel parts', () => {
  const view = createControlsView(VEHICLES.motorcycle.gearControl);
  const turn = (name: string) => view.scene.getObjectByName(name)!.rotation.z;
  const limb = { on: 'wheel' as const, press: 0, lit: false };
  const pose = {
    leftHand: limb, rightHand: limb, leftFoot: limb, rightFoot: limb, part: null, text: null, clutch: 0,
    lever: { from: 1, to: 2, progress: 0.5, column: 0, row: 0 },
  };
  const still = { front: 0, rear: 0, throttle: 0, footDown: false };
  view.update(pose, still);
  const rest = ['leftLever', 'rightLever', 'leftPedal', 'rightPedal'].map(turn);
  const foot = view.scene.getObjectByName('leftFoot')!.position.clone();
  view.update({ ...pose, clutch: 1, part: 'gear', leftFoot: { ...limb, press: -1 } }, { ...still, front: 1, rear: 1 });
  ['leftLever', 'rightLever', 'leftPedal', 'rightPedal'].forEach((name, i) => expect(turn(name), name).not.toBeCloseTo(rest[i]!));
  view.update(pose, { ...still, footDown: true });
  expect(view.scene.getObjectByName('leftFoot')!.position.equals(foot)).toBe(false);
  expect(view.scene.getObjectByName('ground')!.scale.x).toBe(1);
});
