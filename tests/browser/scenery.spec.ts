import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

interface Report {
  calls: number;
  triangles: number;
  programs: number;
  perMesh: { name: string; triangles: number }[];
  kinds: Record<string, number>;
  amber: string[];
  hits: { expected: number; under: number | null; over: number | null }[];
  edges: { road: [number, number]; line: [number, number]; ground: [number, number] }[];
}

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/scenery.html`;
});

test.afterAll(() => server.close());
test.use({ viewport: { width: 844, height: 390 } });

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

test('a full 100 m sample stays inside the limits', async ({ page }) => {
  const report = await open(page, 'view=sample&s=20', 'sample.png');
  console.log(`100 m: ${report.calls} draws, ${report.triangles} triangles, ${report.programs} programs`);
  console.log(report.perMesh.map((m) => `${m.name} ${m.triangles}`).join(', '));
  console.log(Object.entries(report.kinds).map(([k, t]) => `${k} ${t}`).join(', '));
  expect(report.perMesh.length).toBeLessThanOrEqual(12);
  expect(report.perMesh.reduce((sum, m) => sum + m.triangles, 0)).toBeLessThanOrEqual(12000);
  expect(report.programs).toBeLessThanOrEqual(6);
  for (const [kind, triangles] of Object.entries(report.kinds)) {
    expect(triangles, kind).toBeLessThanOrEqual(kind.startsWith('bush') || kind === 'pole' || kind === 'tuft' ? 60 : 150);
  }
  expect(report.amber).toEqual([]);
});

test('the whole piece stays inside the Medium limits, and the bank matches sight', async ({ page }) => {
  for (const [view, s] of [['driver', 30], ['driver', 70], ['driver', 140], ['tilted', 60], ['tilted', 160], ['top', 90]]) {
    const report = await open(page, `view=${view}&s=${s}`, `${view}-${s}.png`);
    console.log(`${view} ${s}: ${report.calls} draws, ${report.triangles} triangles`);
    expect(report.calls).toBeLessThanOrEqual(80);
    expect(report.triangles).toBeLessThanOrEqual(100_000);
    expect(report.hits.length).toBeGreaterThan(15);
    for (const hit of report.hits) {
      expect(hit.under).toBeCloseTo(hit.expected, 1);
      expect(hit.over === null || hit.over > hit.expected + 0.5).toBe(true);
    }
  }
  const { before, after } = await page.evaluate(() => (window as unknown as { leave: () => { before: number; after: number } }).leave());
  expect(after).toBeLessThan(before);
});

test('road edges stay clear in grey', async ({ page }) => {
  const { edges } = await open(page, 'view=edge&s=30', 'edge.png');
  const shot = (await page.screenshot()).toString('base64');
  const contrasts = await page.evaluate(
    async ({ shot, edges }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.filter = 'grayscale(1)';
      context.drawImage(image, 0, 0);
      document.body.replaceChildren(canvas);
      const grey = ([x, y]: [number, number], pick: (values: number[]) => number) => {
        const { data } = context.getImageData(x - 2, y - 2, 5, 5);
        return pick(Array.from({ length: 25 }, (_, i) => data[i * 4]));
      };
      const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
      return edges.map((e) => ({
        line: grey(e.line, (v) => Math.max(...v)) - grey(e.road, mean),
        ground: grey(e.ground, mean) - grey(e.road, mean),
      }));
    },
    { shot, edges },
  );
  await page.screenshot({ path: test.info().outputPath('edge-grey.png') });
  console.log(contrasts.map((c) => `line ${c.line.toFixed(0)} ground ${c.ground.toFixed(0)}`).join(', '));
  for (const c of contrasts) expect(c.line).toBeGreaterThan(60);
});

for (const view of ['kinds', 'houses', 'signs']) {
  test(`${view} sheet`, async ({ page }) => {
    await open(page, `view=${view}`, `${view}.png`);
  });
}
