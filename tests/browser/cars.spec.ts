import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { CARS } from '../../src/sim/vehicle/index.ts';

interface Report {
  stats: Record<string, { triangles: number; calls: number; size: [number, number, number]; bodyWidth: number }>;
  dashTop: number | null;
}

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/cars.html`;
});

test.afterAll(() => server.close());

async function open(page: Page, query: string, picture: string): Promise<Report> {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?${query}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.screenshot({ path: test.info().outputPath(picture) });
  expect(errors).toEqual([]);
  return page.evaluate(() => (window as unknown as { report: Report }).report);
}

test('models match the car data and stay cheap', async ({ page }) => {
  const { stats } = await open(page, 'view=sheet', 'sheet.png');
  for (const id of ['small', 'larger'] as const) {
    const player = stats[`player ${id}`]!;
    expect(player.size[2]).toBeCloseTo(CARS[id].length, 1);
    expect(player.bodyWidth).toBeCloseTo(CARS[id].width, 1);
    expect(player.size[1]).toBeGreaterThan(CARS[id].eye.height + 0.2);
    expect(player.calls).toBe(5);
    expect(stats[`parked ${id}`]!.calls).toBe(1);
  }
  for (const [name, stat] of Object.entries(stats)) {
    expect(stat.calls, name).toBeLessThanOrEqual(6);
    expect(stat.triangles, name).toBeLessThan(2500);
  }
  await test.info().attach('stats', { body: JSON.stringify(stats), contentType: 'application/json' });
  console.log(Object.entries(stats).map(([n, s]) => `${n}: ${s.triangles}t ${s.calls}c ${s.size.map((v) => v.toFixed(2))}`).join('\n'));
});

test('black shapes at 48 px', async ({ page }) => {
  await open(page, 'view=shapes', 'shapes.png');
});

test('from the driver\'s seat at 15, 25 and 40 m', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 520 });
  await open(page, 'view=seat', 'seat.png');
});

for (const car of ['small', 'larger']) {
  test(`${car} dashboard stays in the lower 30% of the view`, async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const { dashTop } = await open(page, `view=driver&car=${car}`, `driver-${car}.png`);
    expect(dashTop).toBeLessThanOrEqual(-0.4);
  });
}
