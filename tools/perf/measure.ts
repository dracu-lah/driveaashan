/**
 * Speed numbers from a built game in Chromium with a 6 times slower processor
 * and a slow network. A computer's numbers, not a phone's.
 *
 *   npm run build && tools/lane.sh node tools/perf/measure.ts [load] [views] [levels] [drive]
 *
 * With no names all four parts run. `DIST` measures another build folder, `PORT` moves the server.
 */
import { chromium, type Browser, type Page } from '@playwright/test';
import { preview } from 'vite';

const SLOWDOWN = 6;
/** A weak mobile connection: 1.6 Mbit/s down, 750 kbit/s up, 150 ms each way. */
const NETWORK = { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 };
const DRIVE_SECONDS = 20;
const parts = process.argv.slice(2);
const wanted = (part: string): boolean => !parts.length || parts.includes(part);

const server = await preview({
  configFile: false,
  base: './',
  build: { outDir: process.env.DIST ?? 'dist' },
  preview: { port: Number(process.env.PORT ?? 4324), strictPort: true },
});
const base = server.resolvedUrls!.local[0]!;
const browser: Browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });

/** Counts the shader programs linked and the longest task, from the first script on. */
const WATCH = `
  window.perf = { longest: 0, programs: [] };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) window.perf.longest = Math.max(window.perf.longest, e.duration);
  }).observe({ type: 'longtask', buffered: true });
  const sources = new WeakMap();
  const gl = WebGL2RenderingContext.prototype;
  const attach = gl.attachShader, link = gl.linkProgram, source = gl.shaderSource;
  gl.shaderSource = function (shader, text) { sources.set(shader, text); source.call(this, shader, text); };
  gl.attachShader = function (program, shader) {
    (program.shaders ??= []).push(sources.get(shader) ?? '');
    attach.call(this, program, shader);
  };
  gl.linkProgram = function (program) {
    const text = (program.shaders ?? []).join('\\n');
    const name = /#define SHADER_TYPE (\\w+)/.exec(text)?.[1] ?? '?';
    const flags = ['USE_INSTANCING', 'USE_FOG', 'USE_COLOR', 'USE_MAP', 'USE_COLOR_ALPHA', 'SRGB_TRANSFER', 'FLAT_SHADED', 'DOUBLE_SIDED']
      .filter((f) => text.includes('#define ' + f));
    if (/return sRGBTransferOETF\\( LinearTransferOETF|return sRGBTransferOETF\\( value/.test(text)) flags.push('toScreen');
    window.perf.programs.push(name + ' ' + flags.join(','));
    link.call(this, program);
  };
`;

async function open(slow: boolean, viewport = { width: 844, height: 390 }) {
  const context = await browser.newContext({ viewport, hasTouch: true, serviceWorkers: 'block' });
  await context.addInitScript(WATCH);
  const page = await context.newPage();
  page.setDefaultTimeout(180_000);
  page.on('pageerror', (error) => console.log(`PAGE ERROR ${error.message}`));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  if (slow) {
    await cdp.send('Network.emulateNetworkConditions', NETWORK);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
  }
  return { context, page, cdp };
}

const ready = (page: Page) => page.locator('canvas#view[data-ready]').waitFor({ state: 'attached' });
const english = (page: Page) => page.getByRole('button', { name: 'English' });
const kB = (bytes: number): string => `${Math.round(bytes / 1000)} kB`;
const longest = (page: Page) => page.evaluate('Math.round(window.perf.longest)');

async function load(): Promise<void> {
  const { context, page } = await open(true);
  await context.addInitScript(`new MutationObserver(() => {
    const seen = window.perf;
    if (!seen.picture && document.querySelector('[class*=screen]')) seen.picture = performance.now();
    if (!seen.drive && document.querySelector('canvas#view[data-ready]')) seen.drive = performance.now();
  }).observe(document, { subtree: true, childList: true, attributes: true });`);
  await page.goto(`${base}?test&variant=0`, { waitUntil: 'commit' });
  await english(page).click();
  await page.locator('.screen-ask .row').first().click();
  await ready(page);
  await page.waitForLoadState('networkidle');
  /** Compressed size of what was asked for before a moment; scripts alone, and everything. */
  const found = (await page.evaluate(() => {
    const { perf } = window as any;
    const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')] as PerformanceResourceTiming[];
    const size = (until: number, script: boolean) =>
      entries.filter((e) => e.startTime < until && (!script || e.name.endsWith('.js'))).reduce((sum, e) => sum + e.encodedBodySize, 0);
    return Object.entries({ 'first picture': perf.picture, 'first drive': perf.drive, 'everything': 1e12 }).map(([name, at]) =>
      [name, Math.round(at), size(at as number, true), size(at as number, false)]);
  })) as [string, number, number, number][];
  for (const [name, at, script, all] of found) console.log(`${name}: ${at < 1e11 ? `${at} ms, ` : ''}script ${kB(script)}, all ${kB(all)}`);
  console.log(`longest step while loading: ${await longest(page)} ms`);
  await context.close();
}

/** A first visit drives at once, so the route map is what the next visit offers, here with every stop open. */
async function toMap(page: Page, settings: Record<string, unknown> = {}): Promise<void> {
  await page.goto(`${base}?test&variant=0`);
  await english(page).click();
  await page.locator('.screen-ask .row').first().click();
  await ready(page);
  await page.evaluate((changed) => {
    const key = 'driveaashan.save';
    const save = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...save, opened: true, settings: { ...save.settings, ...changed } }));
  }, settings);
  await page.reload();
  await page.getByRole('button', { name: 'Route map' }).click();
}

/** A level from its stone on the map (`at` counts from 0), or a parking level by its name. */
async function openLevel(page: Page, at: number | string): Promise<void> {
  if (typeof at === 'number') {
    await page.locator('.stop').nth(at).click();
    await page.getByRole('button', { name: 'Drive', exact: true }).click();
  } else {
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: /^Parking/ }).click();
    await page.getByRole('button', { name: new RegExp(`^${at} `) }).click();
  }
  await ready(page);
}

const stats = (page: Page) =>
  page.evaluate('({ ...window.stage.stats(), mirror: window.stage.mirrorStats()?.calls ?? 0 })') as Promise<
    { calls: number; triangles: number; programs: number; mirror: number }
  >;

/** Shader programs after the first drive's warm-up, with mirrors (medium) and without (low). */
async function views(): Promise<void> {
  for (const lighterGraphics of [false, true]) {
    const { context, page } = await open(false);
    await page.goto(`${base}?test&variant=0`);
    await english(page).click();
    await page.locator('.screen-ask .row').first().click();
    await ready(page);
    if (lighterGraphics) {
      await page.evaluate(() => {
        const key = 'driveaashan.save';
        const save = JSON.parse(localStorage.getItem(key)!);
        localStorage.setItem(key, JSON.stringify({ ...save, settings: { ...save.settings, lighterGraphics: true } }));
      });
      await page.goto(`${base}?test&variant=0&busy`);
      await page.goto(`${base}?test&variant=0`);
      await page.getByRole('button', { name: 'Continue' }).click();
      await ready(page);
    }
    for (const view of ['tilted', 'driver']) {
      await page.waitForTimeout(1500);
      const s = await stats(page);
      console.log(`${lighterGraphics ? 'no mirrors' : 'mirrors'}, ${view}: ${s.programs} programs, ${s.calls} draws, ${s.triangles} triangles, mirror pass ${s.mirror}`);
      await page.keyboard.press('KeyV');
    }
    await context.close();
  }
}

/** The fullest place of each level's first scene: the car is put every 10 m along the road, in both views. */
async function levels(): Promise<void> {
  const levelList: [name: string, at: number | string, vehicle: string][] = [
    ...[0, 1, 2, 3, 4, 5].map((i): [string, number, string] => [`1.${i + 1}`, i, 'car']),
    ...[0, 1, 2].map((i): [string, number, string] => [`2w.${i + 1}`, i, 'scooter']),
    ...['Back into the bay', 'Drive into the bay', 'Stop at the mark', 'Our practice H', 'Narrow gate'].map((n): [string, string, string] => [n, n, 'car']),
  ];
  for (const [name, at, vehicle] of levelList) {
    const { context, page } = await open(false);
    await toMap(page, { vehicle });
    await openLevel(page, at);
    const found = await page.evaluate(async () => {
      const game = window as any;
      const { session, stage } = game;
      const frame = () => new Promise(requestAnimationFrame);
      let calls = 0;
      let triangles = 0;
      let programs = 0;
      for (const view of ['tilted', 'driver']) {
        const run = session.run;
        const player = run.world.player;
        for (const piece of run.path.pieces) {
          const road = piece.road;
          for (let u = 0; u < road.length; u += 10) {
            const s = piece.rev ? road.length - u : u;
            const i = Math.min(road.x.length - 1, Math.round(s / road.step));
            Object.assign(player, { piece: road.id, s: u, rev: piece.rev, x: road.x[i], y: road.y[i], z: road.z[i] });
            player.heading = road.heading[i] + (piece.rev ? Math.PI : 0);
            run.progress.u = piece.start + u;
            const at = { player: { ...player }, actors: run.world.actors.map((a: object) => ({ ...a })) };
            stage.draw(at, at, 1, view, run.world, 5);
            const now = stage.stats();
            calls = Math.max(calls, now.calls);
            triangles = Math.max(triangles, now.triangles);
            programs = Math.max(programs, now.programs);
          }
          await frame();
        }
      }
      return { calls, triangles, programs };
    });
    console.log(`level ${name}: ${found.calls} draws, ${found.triangles} triangles, ${found.programs} programs`);
    await context.close();
  }
}

/** Twenty seconds on the accelerator: script time of each step and picture, and what was allocated. */
async function drive(): Promise<void> {
  const { context, page, cdp } = await open(false);
  await toMap(page);
  await openLevel(page, 0);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
  await page.evaluate(() => {
    const game = window as any;
    game.times = { step: [], draw: [] };
    for (const name of ['step', 'draw']) {
      const run = game.session[name].bind(game.session);
      game.session[name] = (...args: unknown[]) => {
        const from = performance.now();
        run(...args);
        game.times[name].push(performance.now() - from);
      };
    }
    game.perf.longest = 0;
  });
  await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.startSampling', {
    samplingInterval: 8192,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  });
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(DRIVE_SECONDS * 1000);
  const { profile } = await cdp.send('HeapProfiler.stopSampling');
  const allocated = profile.samples.reduce((sum, sample) => sum + sample.size, 0);
  if (process.env.WHO) {
    const by = new Map<string, number>();
    const walk = (node: any, path: string): void => {
      const f = node.callFrame;
      const name = `${f.functionName || '?'} ${f.url.split('/').at(-1)}:${f.lineNumber}:${f.columnNumber}`;
      by.set(`${name} < ${path}`, (by.get(`${name} < ${path}`) ?? 0) + node.selfSize);
      node.children.forEach((c: any) => walk(c, name));
    };
    walk(profile.head, '');
    for (const [k, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log((v / 1e6).toFixed(2), 'MB', k);
  }
  const times = (await page.evaluate('window.times')) as Record<string, number[]>;
  for (const [name, list] of Object.entries(times)) {
    list.sort((a, b) => a - b);
    const at = (share: number) => list[Math.floor((list.length - 1) * share)]!.toFixed(1);
    console.log(`${name}: median ${at(0.5)} ms, 95th ${at(0.95)} ms, ${list.length} in ${DRIVE_SECONDS} s`);
  }
  console.log(`allocated: ${((allocated / 1e6) * (60 / DRIVE_SECONDS)).toFixed(1)} MB a minute`);
  console.log(`longest task while driving: ${await longest(page)} ms; phase at end ${await page.evaluate('window.session.phase')}`);
  console.log(await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')!;
    return `renderer: ${gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL)}`;
  }));
  await context.close();
}

for (const [name, run] of Object.entries({ load, views, levels, drive })) {
  if (!wanted(name)) continue;
  console.log(`== ${name}`);
  await run();
}
await browser.close();
await server.close();
