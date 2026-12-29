import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { LandmarkContent } from '../../src/render/landmarks/index.ts';

interface Report {
  worst: { calls: number; triangles: number; programs: number; vertices: number };
  marks: { kind: string; station: number; triangles: number }[];
}

const content = JSON.parse(readFileSync(new URL('../../content/scenery/P16.json', import.meta.url), 'utf8')) as LandmarkContent;

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/landmarks.html`;
});

test.afterAll(() => server.close());
test.use({ viewport: { width: 844, height: 390 } });

async function open(page: Page, query: string, picture: string): Promise<void> {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?${query}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.screenshot({ path: test.info().outputPath(picture) });
  expect(errors).toEqual([]);
}

for (const { kind, label } of content.landmarks) {
  test(`${kind} alone and in place`, async ({ page }) => {
    for (const view of ['place', 'alone']) {
      await open(page, `kind=${kind}&view=${view}`, `${kind}-${view}.png`);
      await expect(page.getByRole('heading')).toContainText(`${label}, 60 m`);
      await expect(page.getByText('unconfirmed', { exact: true })).toBeVisible();
      await open(page, `kind=${kind}&view=${view}&zoom=1`, `${kind}-${view}-close.png`);
    }
  });
}

test('the landmarks stand in order and P16 stays inside the Medium limits', async ({ page }) => {
  await open(page, '', 'first.png');
  const { worst, marks } = await page.evaluate(() => (window as unknown as { report: () => Report }).report());
  console.log(`P16 worst: ${worst.calls} draws, ${worst.triangles} triangles, ${worst.vertices} vertices, ${worst.programs} programs`);
  console.log(marks.map((m) => `${m.kind} ${m.triangles}`).join(', '));
  const order = [...marks].sort((a, b) => a.station - b.station).map((m) => m.kind);
  expect(order.filter((k) => k !== 'hill')).toEqual(['transformerStop', 'masjid', 'teaStall', 'busStop']);
  expect(marks.find((m) => m.kind === 'hill')!.station).toBe(marks.find((m) => m.kind === 'transformerStop')!.station);
  // The car and its cabin still have to fit on top.
  expect(worst.calls).toBeLessThanOrEqual(70);
  expect(worst.triangles).toBeLessThanOrEqual(90_000);
  expect(worst.programs).toBeLessThanOrEqual(6);
});

test('each landmark is shown for checking and walkers keep clear of the road', () => {
  expect(content.landmarks.every((l) => l.unconfirmed && l.question.length > 20)).toBe(true);
  for (const walk of content.walkers) expect(walk.out).toBeGreaterThanOrEqual(3);
});
