import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

interface Count {
  calls: number;
  triangles: number;
}

interface Report {
  stats: Record<string, Count>;
  table: { id: string; draws: number; triangles: number }[];
  programs: number;
}

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/cast.html`;
});

test.afterAll(() => server.close());
test.use({ viewport: { width: 640, height: 360 } });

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

test('all 25 stand in a line and stay light', async ({ page }) => {
  const report = await open(page, 'view=line', 'line.png');
  console.log(report.table.map((m) => `${m.id} ${m.triangles}t ${m.draws}d`).join(', '));
  expect(report.table).toHaveLength(25);
  for (const { id, draws, triangles } of report.table) {
    expect(draws, id).toBeLessThanOrEqual(8);
    expect(triangles, id).toBeLessThanOrEqual(2000);
  }
});

test('each from the driver\'s seat at 15, 25 and 40 m', async ({ page }) => {
  for (const d of [15, 25, 40]) await open(page, `view=seat&d=${d}`, `seat-${d}.png`);
});

test('the busy street stays inside the Medium limits', async ({ page }) => {
  const report = await open(page, 'view=street', 'street.png');
  const street = report.stats.street!;
  console.log(`street: ${street.calls} draws, ${street.triangles} triangles, ${report.programs} programs`);
  expect(street.triangles).toBeLessThanOrEqual(30_000);
  expect(street.calls).toBeLessThanOrEqual(80);
  expect(report.programs).toBeLessThanOrEqual(3);
});

test('parts move without building geometry or a new program', async ({ page }) => {
  await open(page, 'view=street', 'street-again.png');
  const result = await page.evaluate(() => (window as unknown as { move: () => { geometries: number; programs: number; moved: number } }).move());
  expect(result.geometries).toBe(0);
  expect(result.programs).toBeLessThanOrEqual(3);
  expect(result.moved).toBeGreaterThan(20);
});
