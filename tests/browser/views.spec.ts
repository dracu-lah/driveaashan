import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { chooseEvery, pixelRatio, type RenderStats } from '../../src/render/renderer.ts';

interface Views {
  warm: RenderStats;
  stats: RenderStats;
  probe(): { seen: number[]; hidden: number[] };
  tour(frames: number): void;
  textureMatches(): boolean;
  read(): RenderStats;
  hidden: boolean[];
  drawn(): boolean[];
}

type Win = Window & { views: Views };

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/views.html`;
});

test.afterAll(() => server.close());

test.use({ launchOptions: { args: ['--enable-precise-memory-info'] } });

async function open(page: Page, scene: string, view: string): Promise<void> {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?scene=${scene}&view=${view}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  // Chromium's own notes about reading pixels back are not the game's.
  expect(errors.filter((e) => !e.includes('GPU stall'))).toEqual([]);
}

const SIZES = [
  { width: 640, height: 360 },
  { width: 844, height: 390 },
  { width: 1280, height: 720 },
];

for (const scene of ['P01', 'P05']) {
  for (const view of ['tilted', 'driver', 'reveal', 'top', 'title']) {
    test(`${scene} ${view} at three sizes`, async ({ page }) => {
      for (const size of SIZES) {
        await page.setViewportSize(size);
        await open(page, scene, view);
        await page.screenshot({ path: test.info().outputPath(`${scene}-${view}-${size.width}.png`) });
      }
      const stats = await page.evaluate(() => (window as unknown as Win).views.stats);
      expect(stats.calls).toBeLessThan(30);
      console.log(`${scene} ${view}: ${stats.calls} draws, ${stats.triangles} triangles`);
    });
  }
}

for (const scene of ['P01', 'P05', 'P05rev']) {
  test(`${scene}: the striped blue road is the road the simulation cannot see`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await open(page, scene, 'top');
    await page.screenshot({ path: test.info().outputPath(`${scene}-top.png`) });
    const { matches, seen, hidden } = await page.evaluate(() => {
      const { views } = window as unknown as Win;
      return { matches: views.textureMatches(), ...views.probe() };
    });
    expect(matches).toBe(true);
    expect(seen.length).toBeGreaterThan(20);
    expect(hidden.length).toBeGreaterThan(20);
    // Hidden road is lighter than open road. White paint in the open is lighter still, hence the 95 percent.
    const open95 = seen.sort((a, b) => a - b)[Math.floor(seen.length * 0.95)]!;
    expect(Math.min(...hidden)).toBeGreaterThan(open95);
  });
}

test('a hidden road user is drawn only in the reveal view', async ({ page }) => {
  for (const view of ['tilted', 'driver', 'top', 'reveal']) {
    await open(page, 'P05', view);
    const { hidden, drawn } = await page.evaluate(() => {
      const { views } = window as unknown as Win;
      return { hidden: views.hidden, drawn: views.drawn() };
    });
    expect(hidden).toEqual([true]);
    expect(drawn, view).toEqual([view === 'reveal']);
  }
});

test('few programs, few draws, and no memory growth while drawing', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 640, height: 360 });
  await open(page, 'P05', 'tilted');
  const session = await page.context().newCDPSession(page);
  const heap = async (): Promise<number> => {
    await session.send('HeapProfiler.collectGarbage');
    return (await session.send('Runtime.getHeapUsage')).usedSize;
  };
  const tour = (frames: number) => page.evaluate((n) => (window as unknown as Win).views.tour(n), frames);
  const read = () => page.evaluate(() => (window as unknown as Win).views.read());
  const warm = await page.evaluate(() => (window as unknown as Win).views.warm);
  expect(warm.programs).toBeLessThanOrEqual(6);
  // The first tour fills three's own caches and the optimised code.
  await tour(600);
  const before = await heap();
  await tour(600);
  const after = await heap();
  const end = await read();
  expect(end.programs).toBe(warm.programs);
  expect(end.geometries).toBe(warm.geometries);
  expect(after - before).toBeLessThan(200_000);
  console.log(`programs ${end.programs}, geometries ${end.geometries}, heap ${after - before} B over 600 draws`);
});

test('pixel cap and even pacing', () => {
  expect(pixelRatio(3, 390, 844, 'medium')).toBe(1.25);
  expect(pixelRatio(2, 1280, 800, 'medium') ** 2 * 1280 * 800).toBeCloseTo(0.9e6, -1);
  expect([60, 90, 120].map((hz) => chooseEvery(1000 / hz, 'medium'))).toEqual([1, 2, 2]);
  expect([60, 90, 120].map((hz) => chooseEvery(1000 / hz, 'low'))).toEqual([2, 3, 4]);
  expect(chooseEvery(1000 / 90, 'high', 6)).toBe(1);
});
