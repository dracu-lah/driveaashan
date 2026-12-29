import { expect, type Page, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createServer, type ViteDevServer } from 'vite';

// A dev server, so the careful driver can be handed the controls of the running game.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = server.resolvedUrls!.local[0]!;
});

test.afterAll(() => server.close());

const text = (lang: string, key: string): string =>
  (JSON.parse(readFileSync(`content/text/${lang}/table.json`, 'utf8')) as Record<string, { text: string }>)[key]!.text;

/** The busy road's fast bus, driven carefully to its cards. */
async function drive(page: Page, language: string): Promise<void> {
  await page.goto(`${url}?busy&seed=1&scene=fastBus&test`);
  await page.getByRole('button', { name: language }).click();
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 60_000 });
  await page.evaluate(async () => {
    const path = '/src/app/autopilot.ts';
    const { careful } = await import(/* @vite-ignore */ path);
    const game = window as unknown as { input: { read(dt: number): unknown }; session: { run: unknown } };
    game.input.read = () => careful(game.session.run, true);
  });
  // Stepped here and not by the frames, so a slow computer drives it just the same.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const { session } = window as unknown as { session: { phase: string; step(): void; on(event: object): void } };
          for (let i = 0; i < 300 && session.phase !== 'done'; i++) {
            if (session.phase === 'stop') session.on({ type: 'stop', action: i % 2 ? 'go' : 'tap' });
            session.step();
          }
          return session.phase;
        }),
      { timeout: 150_000, intervals: [200] },
    )
    .toBe('done');
  await page.evaluate('window.session.on({ type: "offer", offer: "carryOn" })');
  await expect(page.locator('.screen-results')).toBeVisible();
}

const SIZES = [
  { width: 640, height: 360 },
  { width: 360, height: 640 },
];

for (const [code, language] of [['en', 'English'], ['ml', 'മലയാളം']] as const) {
  test(`the chaya table after a meeting, in ${code}`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize(SIZES[0]!);
    if (code === 'ml') await page.emulateMedia({ reducedMotion: 'reduce' });
    await drive(page, language);

    const open = page.getByRole('button', { name: text(code, 'table.open') });
    for (const size of SIZES) {
      const tag = `${code}-${size.width}x${size.height}`;
      await page.setViewportSize(size);
      await open.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/chaya-results-${tag}.png` });
      await open.click();
      const table = page.locator('.screen-table');
      const line = table.locator('.chaya-line');
      await expect(line).toHaveText(text(code, 'table.ask'));
      await page.screenshot({ path: `test-results/chaya-ask-${tag}.png` });

      // By keyboard: well ahead of where they met is too far.
      const piece = table.locator('.chaya-you');
      const before = (await piece.boundingBox())!;
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
      expect((await piece.boundingBox())!.y).toBeLessThan(before.y);
      await page.keyboard.press('Enter');
      await expect(line).toHaveText(text(code, 'table.past'));

      // By drag: far back and to the left edge.
      const road = (await table.locator('.chaya-road').boundingBox())!;
      const from = (await piece.boundingBox())!;
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(road.x + 2, road.y + road.height * 0.85, { steps: 5 });
      await page.mouse.up();
      await expect(line).toHaveText(text(code, 'table.good'));
      await page.waitForTimeout(2600);
      await page.screenshot({ path: `test-results/chaya-good-${tag}.png` });

      const spill = await table.locator('.screen-body').evaluate((body) => [body.scrollWidth - body.clientWidth, body.scrollHeight - body.clientHeight]);
      expect(spill).toEqual([0, 0]);
      await page.keyboard.press('Escape');
      await expect(page.locator('.screen-results')).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}
