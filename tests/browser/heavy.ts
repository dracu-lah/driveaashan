/** Shared by `bus.spec.ts` and `lorry.spec.ts`: the test page has its own dev server. */
import { expect, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

export interface Report {
  main: { calls: number; triangles: number };
  programs: number;
}

export async function serve(): Promise<{ server: ViteDevServer; url: string }> {
  const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  return { server, url: `${server.resolvedUrls!.local[0]}tests/browser/pages/heavy.html` };
}

export async function open(page: Page, url: string): Promise<void> {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto(url);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  expect(errors).toEqual([]);
}

export const report = (page: Page) => page.evaluate(() => (window as unknown as { report: Report }).report);
export const show = (page: Page, state: object) =>
  page.evaluate((s) => (window as unknown as { show: (s: object) => Report }).show(s), state);
