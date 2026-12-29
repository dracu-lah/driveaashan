/** Every vehicle can be heard on a phone speaker, and nothing clips. */
import { expect, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { VehicleId } from '../../src/sim/types.ts';
import { driving } from './fixtures/loud-scenes.ts';
import type { Measure, Scene } from './fixtures/loudness.ts';

declare const measure: Measure;

/** dB from 300 to 3000 Hz. */
const FLOOR = { idle: -37, pull: -32, cruise: -32, brake: -35 };
const VEHICLES: VehicleId[] = ['small', 'larger', 'scooter', 'motorcycle', 'auto', 'electricAuto', 'goodsAuto', 'bus', 'schoolBus', 'van', 'lorry', 'goodsCarrier', 'tipper'];

let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/fixtures/loudness.html`;
});
test.afterAll(() => server.close());
test.beforeEach(async ({ page }) => {
  await page.goto(url);
  await page.waitForFunction(() => 'measure' in window);
});

const levels = (page: import('@playwright/test').Page, scene: Scene) => page.evaluate((s) => measure(s), scene);

for (const vehicle of VEHICLES) {
  test(`${vehicle} is heard on a small speaker`, async ({ page }) => {
    for (const [state, frame] of Object.entries(driving(vehicle))) {
      // An electric motor makes no sound at rest.
      if (vehicle === 'electricAuto' && state === 'idle') continue;
      const { phone, peak } = await levels(page, { vehicle, frame });
      // It hums rather than revs, and lower the slower it goes.
      const softer = vehicle === 'electricAuto' ? 3 : 0;
      expect(phone, state).toBeGreaterThan(FLOOR[state as keyof typeof FLOOR] - softer);
      expect(peak, state).toBeLessThan(-1);
    }
  });
}

test('everything at once stays under the ceiling', async ({ page }) => {
  for (const vehicle of ['small', 'auto', 'lorry'] as const) {
    const { peak } = await levels(page, {
      vehicle,
      birds: true,
      frame: {
        ...driving(vehicle).pull, horn: true, rain: true, squeal: true, gravel: 1, buzzer: true,
        others: [{ id: 'b', type: 'bus', gain: 1, pan: 0, muffled: false }],
        shots: [{ sound: 'hornBus', gain: 1, length: 1.5 }],
      },
    });
    expect(peak, vehicle).toBeLessThan(-1);
  }
});

test('the road is heard from 20 km/h and the brakes over it', async ({ page }) => {
  const at = async (speed: number, brake = 0) => (await levels(page, { vehicle: 'small', frame: { speed, brake } })).phone;
  expect(await at(20 / 3.6)).toBeGreaterThan(-41);
  expect(await at(40 / 3.6)).toBeGreaterThan(await at(20 / 3.6));
  expect(await at(3, 0.5)).toBeGreaterThan((await at(3)) + 6);
});

test('single sounds are heard', async ({ page }) => {
  const sounds = ['handbrake', 'gear', 'indicator', 'hump', 'wiper', 'belt', 'stop', 'thud', 'airHiss', 'airDoor', 'doorClunk', 'brakeSettle'] as const;
  for (const sound of sounds) {
    const { phone } = await levels(page, { vehicle: 'bus', frame: { shots: [{ sound }] }, window: [0, 0.3] });
    expect(phone, sound).toBeGreaterThan(-40);
  }
});
