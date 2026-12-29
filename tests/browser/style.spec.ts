import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

// The sample is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let base: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  base = `${server.resolvedUrls!.local[0]}tests/browser/pages/`;
});

test.afterAll(() => server.close());

const SCREENS = ['hud'];
const SIZES = [{ width: 640, height: 360 }, { width: 360, height: 640 }];

async function open(page: Page, path: string): Promise<void> {
  const errors: string[] = [];
  page.on('console', (message) => {
    const { type, text } = { type: message.type(), text: message.text() };
    if ((type === 'error' || type === 'warning') && !text.includes('GPU stall')) errors.push(text);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + path);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  expect(errors).toEqual([]);
}

/** Parts that leave the screen, cut their words, are too small to press, or cover each other. */
const faults = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const box = (e: Element) => e.getBoundingClientRect();
    const name = (e: Element) => `${e.getAttribute('class')} "${e.textContent?.slice(0, 16)}"`;
    for (const e of document.querySelectorAll('button, .board, .paper, .strip, .hint, .speed, .steer')) {
      const r = box(e);
      if (r.left < -1 || r.right > innerWidth + 1) found.push(`${name(e)} leaves the screen`);
      if (e.matches('button') && (r.width < 48 || r.height < 48)) found.push(`${name(e)} is ${r.width} x ${r.height}`);
    }
    for (const e of document.querySelectorAll('.ctl span:not(.icon), .pill > span, .choice span')) {
      const around = box(e.parentElement!), r = box(e);
      if (r.left < around.left - 1 || r.right > around.right + 1) found.push(`${name(e)} is wider than its part`);
    }
    const parts = [...document.querySelectorAll('.hud > :not(iframe)')];
    parts.forEach((a, i) => {
      for (const b of parts.slice(i + 1)) {
        const one = box(a), two = box(b);
        const x = Math.min(one.right, two.right) - Math.max(one.left, two.left);
        const y = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top);
        if (x > 1 && y > 1) found.push(`${name(a)} covers ${name(b)}`);
      }
    });
    return found;
  });

for (const screen of SCREENS) {
  test(`${screen} fits in both languages and sizes`, async ({ page }) => {
    test.setTimeout(90_000);
    for (const size of SIZES) {
      await page.setViewportSize(size);
      for (const lang of ['en', 'ml']) {
        await open(page, `style.html?screen=${screen}&lang=${lang}`);
        await page.screenshot({ path: test.info().outputPath(`${screen}-${lang}-${size.width}.png`) });
        expect(await faults(page), `${lang} ${size.width}`).toEqual([]);
      }
    }
  });
}

test('the sample road stays inside the budgets', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await open(page, 'style-road.html');
  await page.screenshot({ path: test.info().outputPath('road.png') });
  const report = await page.evaluate(() => (window as unknown as {
    report: { calls: number; triangles: number; programs: number; chunks: { calls: number; triangles: number }[] };
  }).report);
  console.log(JSON.stringify(report));
  expect(report.programs).toBeLessThanOrEqual(6);
  for (const chunk of report.chunks) {
    expect(chunk.calls).toBeLessThanOrEqual(12);
    expect(chunk.triangles).toBeLessThanOrEqual(12_000);
  }
});
