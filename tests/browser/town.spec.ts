import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/town.html`;
});

test.afterAll(() => server.close());

async function open<Report>(page: Page, query: string, picture: string): Promise<Report> {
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

test.describe('signs', () => {
  test.use({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 2 });

  test('every two differ on the screen at 40 m', async ({ page }) => {
    type Cell = { kind: string; x: number; y: number; w: number; h: number };
    const { cells } = await open<{ cells: Cell[] }>(page, 'view=signs&d=40', 'signs-40.png');
    const shot = (await page.screenshot()).toString('base64');
    const closest = await page.evaluate(
      async ({ shot, cells }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${shot}`;
        await image.decode();
        const flat = document.createElement('canvas');
        [flat.width, flat.height] = [image.width, image.height];
        const g = flat.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(image, 0, 0);
        const ratio = image.width / innerWidth;
        // The plate only: the middle of the cell, above its post.
        const pixels = cells.map((c) => g.getImageData((c.x + c.w / 2 - 9) * ratio, (c.y + c.h / 2 - 9) * ratio, 18 * ratio, 18 * ratio).data);
        let least = { pair: '', count: Infinity };
        for (let a = 0; a < pixels.length; a++) {
          for (let b = a + 1; b < pixels.length; b++) {
            let count = 0;
            for (let i = 0; i < pixels[a]!.length; i += 4) {
              const apart = [0, 1, 2].reduce((sum, k) => sum + Math.abs(pixels[a]![i + k]! - pixels[b]![i + k]!), 0);
              if (apart > 90) count++;
            }
            if (count < least.count) least = { pair: `${cells[a]!.kind} ${cells[b]!.kind}`, count };
          }
        }
        return least;
      },
      { shot, cells },
    );
    console.log(`closest pair at 40 m: ${closest.pair}, ${closest.count} pixels`);
    expect(closest.count, closest.pair).toBeGreaterThanOrEqual(6);
  });

  test('up close', async ({ page }) => {
    await open(page, 'view=signs&d=6', 'signs-6.png');
  });
});

for (const [width, height] of [[640, 360], [360, 640]] as const) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height } });

    test('a full junction stays inside the drawing limits on Low', async ({ page }) => {
      for (const [cam, s] of [['tilted', 62], ['driver', 62], ['tilted', 40], ['driver', 40], ['over', 62], ['mirror', 62]] as const) {
        const { stats } = await open<{ stats: { calls: number; triangles: number } }>(page, `view=street&cam=${cam}&s=${s}`, `${cam}-${s}.png`);
        console.log(`${width}x${height} ${cam} ${s}: ${stats.calls} draws, ${stats.triangles} triangles`);
        expect.soft(stats.calls, `${cam} ${s} draws`).toBeLessThanOrEqual(cam === 'mirror' ? 25 : 60);
        expect.soft(stats.triangles, `${cam} ${s} triangles`).toBeLessThanOrEqual(60_000);
      }
    });
  });
}
