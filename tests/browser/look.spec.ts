import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { RenderStats } from '../../src/render/renderer.ts';

interface Look {
  draw(view: 'tilted' | 'driver', frames: number): void;
  set(next: { side?: -1 | 0 | 1; right?: number; z?: number; shown?: boolean; still?: boolean; speed?: number }): void;
  where(): { x: number; y: number; z: number };
  stats(): RenderStats;
}
type Win = Window & { look: Look };

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/look.html`;
});

test.afterAll(() => server.close());

const SIZES = [
  { width: 360, height: 640 },
  { width: 640, height: 360 },
];
const VIEWS = ['tilted', 'driver'] as const;

async function open(page: Page, type: string): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?type=${type}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  expect(errors).toEqual([]);
}

/** Sets the scene, lets the view swing and returns the picture. */
async function picture(page: Page, view: 'tilted' | 'driver', next: Parameters<Look['set']>[0], path?: string): Promise<Buffer> {
  await page.evaluate(
    ({ view, next }) => {
      const { look } = window as unknown as Win;
      look.set(next);
      look.draw(view, 30);
    },
    { view, next },
  );
  return page.screenshot(path ? { path } : {});
}

const where = (page: Page) => page.evaluate(() => (window as unknown as Win).look.where());

test('a car on the crossing road is in the picture during a look', async ({ page }) => {
  test.setTimeout(360_000);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await open(page, 'car');
    for (const view of VIEWS) {
      for (const [side, right, z] of [[1, 5, 1.5], [1, 20, 1.5], [1, 40, 1.5], [-1, -20, -1.5]] as const) {
        const name = `${view} ${size.width} ${right} m`;
        const seen = await picture(page, view, { side, right, z, shown: true });
        const at = await where(page);
        expect(Math.abs(at.x), name).toBeLessThan(0.97);
        expect(Math.abs(at.y), name).toBeLessThan(0.97);
        expect(at.z, name).toBeLessThan(1);
        // It changes the picture, so no wall or cabin hides all of it.
        expect(seen.equals(await picture(page, view, { shown: false })), name).toBe(false);
      }
      await picture(page, view, { side: 0, right: 20, z: 1.5, shown: true });
      const ahead = await where(page);
      // Only the upright picture is too narrow to show it without the look.
      if (size.width < size.height) expect(Math.abs(ahead.x)).toBeGreaterThan(1);
    }
  }
});

test('pictures of a car, a bus and a scooter both ways, and the cost of the swing', async ({ page }) => {
  test.setTimeout(360_000);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    for (const type of ['car', 'bus', 'scooter']) {
      await open(page, type);
      for (const view of VIEWS) {
        const stats = () => page.evaluate(() => (window as unknown as Win).look.stats());
        await picture(page, view, { side: 0, right: 20, z: 1.5 });
        const now = await stats();
        for (const [side, right, z] of [[1, 20, 1.5], [-1, -20, -1.5]] as const) {
          const name = `${type}-${view}-${size.width}-${side > 0 ? 'right' : 'left'}`;
          await picture(page, view, { side, right, z }, test.info().outputPath(`${name}.png`));
          const then = await stats();
          console.log(`${name}: ${then.calls} draws (${now.calls}), ${then.triangles} triangles (${now.triangles})`);
          // The drawing limits, as in tests/render/draws.test.ts.
          expect.soft(then.calls, name).toBeLessThanOrEqual(60);
          expect.soft(then.triangles, name).toBeLessThanOrEqual(60_000);
        }
      }
    }
  }
});

test('at speed the road ahead stays, and with reduced motion the view cuts', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, 'car');
  // A point far up the road ahead, not on the crossing road.
  for (const view of VIEWS) {
    await picture(page, view, { side: 1, right: 0, z: -30, speed: 12, shown: true });
    expect(Math.abs((await where(page)).x), view).toBeLessThan(1);
  }
  await picture(page, 'tilted', { side: 0, speed: 0, right: 20, z: 1.5 });
  const at = await page.evaluate(() => {
    const { look } = window as unknown as Win;
    look.set({ still: true, side: 1 });
    look.draw('tilted', 1);
    return look.where();
  });
  expect(Math.abs(at.x)).toBeLessThan(1);
});
