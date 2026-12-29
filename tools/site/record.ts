/**
 * Records the site's pictures and video from the running game into site/media/.
 *
 *   npm run record                             builds, then films everything
 *   node tools/site/record.ts stop parking     films only the scenes named
 *
 * PORT moves the server. Run it again whenever the game looks better: the pages
 * read the new files. A changed menu is mended in game.ts.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, type Browser } from '@playwright/test';
import { SIGN_KINDS } from '../../src/render/road/signs.ts';
import { createServer, preview } from 'vite';
import { MEDIA, still } from './film.ts';
import { FILMS, heroes, STILLS, type Shoot } from './scenes.ts';
import { shootShares } from './share.ts';

const root = resolve(import.meta.dirname, '../..');
const port = Number(process.env.PORT ?? 4283);
const frames = mkdtempSync(join(tmpdir(), 'vd-record-'));
const only = process.argv.slice(2);
const wanted = (name: string) => !only.length || only.includes(name);
mkdirSync(MEDIA, { recursive: true });
process.chdir(root);

async function vehicles(browser: Browser): Promise<void> {
  const server = await createServer({ root, server: { port: port + 1 }, logLevel: 'warn' });
  await server.listen();
  // Another port is taken when that one is busy.
  const origin = server.resolvedUrls!.local[0];
  const page = await browser.newPage({ viewport: { width: 480, height: 360 }, deviceScaleFactor: 2 });
  for (const model of ['player', 'larger', 'scooter', 'motorcycle', 'auto', 'bus', 'lorry']) {
    await page.goto(`${origin}tools/site/studio.html?model=${model}`);
    await page.locator('canvas[data-ready]').waitFor();
    await still(page, frames, `model-${model}`, 480, true);
  }
  await page.setViewportSize({ width: 200, height: 360 });
  for (const sign of SIGN_KINDS) {
    await page.goto(`${origin}tools/site/studio.html?sign=${sign}`);
    await page.locator('canvas[data-ready]').waitFor();
    await still(page, frames, `sign-${sign}`, 200, true);
  }
  await page.close();
  await server.close();
}

const server = await preview({ root, preview: { port, strictPort: true } });
const browser = await chromium.launch({ args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] });
const shoot: Shoot = { browser, origin: `http://localhost:${port}`, frames };
const info = join(MEDIA, 'media.json');
try {
  const seconds: Record<string, number> = only.length ? JSON.parse(readFileSync(info, 'utf8')).seconds : {};
  for (const [name, film] of Object.entries(FILMS)) if (wanted(name)) seconds[name] = await film(shoot);
  for (const [name, scene] of Object.entries(STILLS)) if (wanted(name)) await scene(shoot);
  // The share pictures are drawn over the wide hero, from its PNG.
  if (wanted('hero')) await shootShares(browser, await heroes(shoot), MEDIA);
  if (wanted('vehicles')) await vehicles(browser);
  writeFileSync(info, `${JSON.stringify({ recorded: new Date().toISOString().slice(0, 10), seconds }, null, 2)}\n`);
} finally {
  await browser.close();
  await server.close();
  rmSync(frames, { recursive: true, force: true });
}
