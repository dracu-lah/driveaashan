import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { MirrorId } from '../../src/render/player/mirrors.ts';
import type { RenderStats } from '../../src/render/renderer.ts';

interface Frame {
  passes: number;
  main: RenderStats;
  mirrorCalls: number;
  inset: boolean;
}

interface Hooks {
  warm: RenderStats;
  ids: MirrorId[];
  events: boolean[];
  frame(ids?: MirrorId[], inset?: boolean, ms?: number): Frame | null;
  pixels(id: MirrorId): number[];
  shows(): Record<MirrorId, string[]>;
  state(): { quality: string; ratio: number; programs: number };
  opacity(actor: number, visible: boolean, dt: number): number;
  lose(): void;
  restore(): void;
}

type Win = Window & { test: Hooks };

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/mirrors.html`;
});

test.afterAll(() => server.close());
test.use({ viewport: { width: 640, height: 360 } });
// A busy computer can take most of the default 30 s to serve the first page.
test.describe.configure({ timeout: 90_000 });

const errors: string[] = [];

async function open(page: Page, quality: string, view = 'driver'): Promise<void> {
  errors.length = 0;
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?quality=${quality}&view=${view}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  expect(errors).toEqual([]);
}

const LEVELS = ['low', 'medium', 'high'];

test('every quality level shows and hides the same road users', async ({ page }) => {
  const lists: unknown[] = [];
  for (const quality of LEVELS) {
    await open(page, quality);
    const shows = await page.evaluate(() => {
      const { test } = window as unknown as Win;
      for (let i = 0; i < 12; i++) test.frame(test.ids, false, 40);
      return test.shows();
    });
    await page.screenshot({ path: test.info().outputPath(`${quality}.png`) });
    lists.push(shows);
  }
  expect(lists[1]).toEqual(lists[0]);
  expect(lists[2]).toEqual(lists[0]);
  const shows = lists[0] as Record<MirrorId, string[]>;
  expect(shows.insideMirror).toContain('behind');
  expect(shows.rightMirror).toContain('right');
  expect(shows.leftMirror).toContain('left');
  for (const list of Object.values(shows)) {
    // Not seen by the simulation, and in the blind spot.
    expect(list).not.toContain('unseen');
    expect(list).not.toContain('beside');
  }
});

for (const quality of LEVELS) {
  test(`${quality}: at most one mirror pass a picture, and never with the extra view`, async ({ page }) => {
    await open(page, quality);
    const result = await page.evaluate(() => {
      const { test } = window as unknown as Win;
      const both: MirrorId[] = ['leftMirror', 'rightMirror'];
      const frames: Frame[] = [];
      for (let i = 0; i < 60; i++) frames.push(test.frame(both)!);
      const open = test.frame(both, true)!;
      // Closed again, each glass that was open goes back to a still picture, one a frame.
      for (let i = 0; i < 5; i++) test.frame([], true);
      const closed: Frame[] = [];
      for (let i = 0; i < 20; i++) closed.push(test.frame([], true)!);
      return {
        most: Math.max(...frames.map((f) => f.passes)),
        passes: frames.reduce((n, f) => n + f.passes, 0),
        main: frames[0]!.main.calls,
        mirror: frames.at(-1)!.mirrorCalls,
        insetWithMirror: open.inset,
        insetAlone: closed.every((f) => f.inset),
        passesWithInset: closed.reduce((n, f) => n + f.passes, 0),
        warm: test.warm.programs,
        programs: test.state().programs,
        pixels: test.pixels('insideMirror'),
      };
    });
    console.log(`${quality}: main ${result.main} draws, mirror ${result.mirror} draws, ${result.passes} passes in 60, ${result.programs} programs`);
    expect(result.most).toBe(quality === 'low' ? 0 : 1);
    if (quality === 'low') expect(result.passes).toBe(0);
    else expect(result.passes).toBeGreaterThanOrEqual(quality === 'high' ? 58 : 28);
    expect(result.main).toBeLessThan(30);
    expect(result.mirror).toBeLessThanOrEqual(25);
    expect(result.insetWithMirror).toBe(false);
    expect(result.insetAlone).toBe(true);
    expect(result.passesWithInset).toBe(0);
    expect(result.programs).toBe(result.warm);
    expect(result.programs).toBeLessThanOrEqual(10);
    // Sky at the top of the frame, darker road or ground below.
    expect(result.pixels[0]).toBeGreaterThan(result.pixels[2]!);
  });
}

test('quality drops by itself on slow frames', async ({ page }) => {
  await open(page, 'high', 'tilted');
  const states = await page.evaluate(() => {
    const { test } = window as unknown as Win;
    const first = test.state();
    // The screen's refresh time is read from the first pictures.
    for (let i = 0; i < 70; i++) test.frame();
    for (let i = 0; i < 1200; i++) test.frame([], false, 80);
    return [first, test.state()];
  });
  expect(states[0]!.quality).toBe('high');
  expect(states[1]!.quality).toBe('low');
});

test('a lost graphics context comes back low and asks for the scene restart', async ({ page }) => {
  await open(page, 'high');
  await page.evaluate(() => (window as unknown as Win).test.lose());
  await page.waitForFunction(() => (window as unknown as Win).test.events.length === 1);
  expect(await page.evaluate(() => (window as unknown as Win).test.frame())).toBeNull();
  await page.evaluate(() => (window as unknown as Win).test.restore());
  await page.waitForFunction(() => (window as unknown as Win).test.events.length === 2);
  const after = await page.evaluate(() => {
    const { test } = window as unknown as Win;
    const frame = test.frame(['insideMirror']) ?? test.frame(['insideMirror']);
    return { events: test.events, quality: test.state().quality, frame };
  });
  expect(after.events).toEqual([true, false]);
  expect(after.quality).toBe('low');
  expect(after.frame!.passes).toBe(0);
  expect(after.frame!.main.calls).toBeGreaterThan(0);
});

test('a road user that comes into view fades in, and goes at once', async ({ page }) => {
  await open(page, 'medium', 'tilted');
  const seen = await page.evaluate(() => {
    const { test } = window as unknown as Win;
    test.opacity(0, false, 0.1);
    return [test.opacity(0, true, 0.1), test.opacity(0, true, 0.1), test.opacity(0, true, 1)];
  });
  expect(seen[0]).toBeCloseTo(0.25);
  expect(seen[1]).toBeCloseTo(0.5);
  expect(seen[2]).toBe(1);
});
