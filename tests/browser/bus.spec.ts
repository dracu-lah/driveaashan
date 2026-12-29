import { expect, test } from '@playwright/test';
import type { ViteDevServer } from 'vite';
import { open, report, serve, show } from './heavy.ts';

let server: ViteDevServer;
let url: string;
test.beforeAll(async () => ({ server, url } = await serve()));
test.afterAll(() => server.close());

test('bus: the cab moves with the state', async ({ page }) => {
  await open(page, `${url}?vehicle=bus&view=cab`);
  const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  await shot('rest');
  const seen = [await report(page)];
  for (const [name, state] of [
    ['turning', { steer: 0.3 }],
    ['gear', { steer: 0, clutch: 1, shift: { kind: 'up', t: 0.6, from: 1, to: 2 } }],
    ['door', { clutch: 0, shift: { kind: null, t: 0, from: 1, to: 1 }, door: 'open', air: 4 }],
  ] as const) {
    seen.push(await show(page, state));
    await shot(name);
  }
  for (const { main } of seen) expect(main.calls).toBeLessThan(60);
  // The first gear change brings the panel's outline shader, as in the car; nothing after it.
  expect(seen[1]!.programs).toBe(seen[0]!.programs);
  expect(seen[3]!.programs).toBe(seen[2]!.programs);
});

test('bus: outside, with its traces', async ({ page }) => {
  for (const view of ['front', 'rear', 'tilted']) {
    await open(page, `${url}?vehicle=bus&view=${view}`);
    await page.screenshot({ path: test.info().outputPath(`${view}.png`) });
  }
  await open(page, `${url}?vehicle=bus&view=front`);
  await show(page, { door: 'open' });
  await page.screenshot({ path: test.info().outputPath('door-open.png') });
});

test('bus and lorry as black shapes, beside the ones in traffic', async ({ page }) => {
  await open(page, `${url}?view=shapes`);
  await page.screenshot({ path: test.info().outputPath('shapes.png') });
});
