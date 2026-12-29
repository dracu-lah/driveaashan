/**
 * The installable game: offline after the first visit, a new version that waits,
 * kept progress, and a website the worker leaves alone. Each test serves its own
 * copy of the build, so it can take the host away or change the version.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { preview } from 'vite';
import { writeWorker } from '../../tools/pwa/worker.ts';
import { counting, fakeServices, REPORT } from './counting.ts';
import { driveByTheLights } from './lights.ts';

test.use({ viewport: { width: 844, height: 390 } });

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};

let folder: string;
let server: Server;
let url: string;

test.beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'vd-offline-'));
  cpSync('dist', folder, { recursive: true });
  server = createServer((request, response) => {
    const path = new URL(request.url!, 'http://host').pathname;
    try {
      const body = readFileSync(join(folder, path === '/' ? 'index.html' : path));
      response.writeHead(200, { 'content-type': TYPES[extname(path) || '.html'] ?? 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, done));
  url = `http://localhost:${(server.address() as AddressInfo).port}/`;
});

const takeHostAway = async (): Promise<void> => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
};

test.beforeEach(({ context }) => fakeServices(context));

test.afterEach(async () => {
  if (server.listening) await takeHostAway();
  rmSync(folder, { recursive: true, force: true });
});

const controlled = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30_000 });
const cacheNames = (page: Page) => page.evaluate(() => caches.keys());

async function ride(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'English' }).click();
  const car = page.locator('.screen-ask .row').first();
  if (await car.isVisible()) await car.click();
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
}

test('after one visit everything is there with no host, and a level can be driven', async ({ page, context }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?test`);
  await controlled(page);
  await takeHostAway();
  await context.setOffline(true);
  await page.reload();

  // Every built file, so a level added later is in without a list to edit.
  const listed = JSON.parse(readFileSync(join(folder, 'sw.js'), 'utf8').match(/const FILES = (.*);/)![1]!) as Record<string, string>;
  const failed = await page.evaluate(async (paths) => {
    const answers = await Promise.all(paths.map(async (path) => ((await fetch(path)).ok ? null : path)));
    return answers.filter(Boolean);
  }, Object.keys(listed));
  expect(failed).toEqual([]);
  await page.waitForFunction('window.connection');
  expect(await page.evaluate('window.connection.check()')).toBe(false);

  await ride(page);
  await driveByTheLights(page);
  await expect.poll(() => page.evaluate('window.session.run.world.level.id'), { timeout: 20_000 }).toBe('1.1');
  expect(errors).toEqual([]);
});

test('a new version waits for the player and keeps the progress', async ({ page }) => {
  await page.goto(url);
  await controlled(page);
  await ride(page);
  const save = await page.evaluate(() => JSON.stringify(localStorage));
  expect(save).toContain('en');
  const before = await cacheNames(page);

  const index = join(folder, 'index.html');
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', '<head><meta name="next-version">'));
  writeWorker(folder);
  const next = page.locator('meta[name="next-version"]');

  await page.reload();
  await expect(page.getByText('A new version is ready.')).toBeVisible({ timeout: 30_000 });
  // Offered, not taken.
  await page.reload();
  await expect(next).toHaveCount(0);

  await page.getByRole('button', { name: 'Use new version' }).click();
  await expect(next).toHaveCount(1, { timeout: 30_000 });
  await expect.poll(() => cacheNames(page)).toHaveLength(1);
  expect(await cacheNames(page)).not.toEqual(before);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(save);
  await expect(page.getByText('A new version is ready.')).toHaveCount(0);
});

test('the install button shows only when the browser offers it', async ({ page }) => {
  await page.goto(url);
  const button = page.getByRole('button', { name: 'Install the game' });
  await expect(page.locator('.screen-start')).toBeVisible();
  await expect(button).toHaveCount(0);
  await page.evaluate(() => {
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: () => Promise.resolve(void (document.title = 'prompted')),
    });
    dispatchEvent(offer);
  });
  await button.click();
  await expect(page).toHaveTitle('prompted');
  await expect(button).toHaveCount(0);
});

test('the worker leaves the visitor count alone', async ({ page }) => {
  test.skip(!counting(), 'this build has no token');
  await page.goto(url);
  await controlled(page);
  const beacon = page.waitForResponse(/beacon\.min\.js/);
  const report = page.waitForRequest(REPORT);
  await page.reload();
  expect((await beacon).fromServiceWorker()).toBe(false);
  await report;
  const cached = await page.evaluate(async () => {
    const all = await Promise.all((await caches.keys()).map(async (name) => (await (await caches.open(name)).keys()).map((r) => r.url)));
    return all.flat();
  });
  expect(cached.filter((address) => address.includes('cloudflare'))).toEqual([]);
});

test('the website pages are not served by the game worker', async ({ page }) => {
  const site = await preview({ configFile: 'site/vite.config.ts', preview: { port: 0 } });
  const base = site.resolvedUrls!.local[0]!;
  try {
    await page.goto(`${base}play/`);
    await controlled(page);
    const scopes = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => r.scope));
    expect(scopes).toEqual([`${base}play/`]);
    await page.goto(`${base}en/`);
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  } finally {
    await site.close();
  }
});
