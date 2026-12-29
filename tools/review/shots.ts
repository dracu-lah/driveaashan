/**
 * One set of pictures of the real game for reviewers:
 *   npm run review:shots -- <folder> [group or level ...]
 * The production build runs in headless Chromium on this computer's graphics
 * chip. Drives are the recorded careful drivers of the drive tests; mistakes
 * are a foot flat on the accelerator. `PORT` picks the port, `JOBS` how many
 * pages run at once.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from '@playwright/test';
import { preview } from 'vite';
import { createAlbum, DESKTOP, PHONE, UPRIGHT } from './album.ts';
import { BUSY, CAR_LEVELS, HEAVY, PARKING, recordAll, RIDES, TOWN, type Drives } from './drives.ts';
import { busyCarelessJob, busyJob } from './busy.ts';
import { controlJob } from './controls.ts';
import { levelJob, mistakeJob } from './levels.ts';
import { menuJobs } from './menus.ts';
import { drillJob, quizJob } from './practice.ts';
import { EXTRA_DRIVES, extraJobs } from './extras.ts';
import { heavyJobs } from './heavy.ts';
import { createKit, LANGS, type Job } from './kit.ts';

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error('Say where the pictures go: npm run review:shots -- <folder>');
const out = resolve(folder);
const port = Number(process.env.PORT ?? 4173);
const root = fileURLToPath(new URL('../..', import.meta.url));
/** A group or a level by its whole name, or all of a kind: `bus` is bus.1 to bus.8 and not `busy`. */
const wanted = (name: string): boolean => only.length === 0 || only.some((part) => name === part || name.startsWith(`${part}.`));

const album = createAlbum(out);
const jobs: Job[] = [];
let browser: Browser;
const kit = createKit(() => browser, album, port);

function plan(drives: Drives): void {
  const add = (group: string, list: Job[]) => wanted(group) && jobs.push(...list);
  for (const lang of LANGS) {
    for (const size of [PHONE, UPRIGHT, DESKTOP]) add('menus', menuJobs(kit, album, lang, size));
    for (const size of [PHONE, DESKTOP]) {
      add('controls', [controlJob(kit, album, lang, size)]);
      if (size === PHONE || lang === 'en') add('drills', [drillJob(kit, album, drives, lang, size)]);
    }
    for (const size of [PHONE, UPRIGHT, DESKTOP]) add('questions', [quizJob(kit, album, lang, size)]);
    for (const id of [...CAR_LEVELS, ...TOWN, ...PARKING, ...Object.keys(RIDES)]) {
      add(id, [levelJob(kit, album, drives, id, lang, PHONE), mistakeJob(kit, album, drives, id, lang)]);
      if (lang === 'en' && ['1.2', '1.4', '2w.1'].includes(id)) add(id, [levelJob(kit, album, drives, id, lang, DESKTOP)]);
    }
    add('busy', BUSY.flatMap((scene) => [busyJob(kit, album, drives, scene, lang, PHONE), busyCarelessJob(kit, album, scene, lang)]));
  }
  add('busy', ['walkers', 'fastBus'].map((scene) => busyJob(kit, album, drives, scene, 'en', DESKTOP)));
  for (const id of HEAVY) add(id, heavyJobs(kit, album, drives, id));
  for (const [group, list] of extraJobs(kit, album, drives)) add(group, list);
}

const ids = [...CAR_LEVELS, ...TOWN, ...PARKING, ...Object.keys(RIDES), ...HEAVY, 'busy', 'drills'].filter(wanted);
for (const [group, needs] of Object.entries(EXTRA_DRIVES)) if (wanted(group) && !ids.includes(needs)) ids.push(needs);
console.log(`recording ${ids.length} drives`);
const drives = await recordAll(ids);
plan(drives);

if (!only.length) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const server = await preview({ root, preview: { port, strictPort: true } });
browser = await chromium.launch({ args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] });
const total = jobs.length;
async function worker(): Promise<void> {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const [name, run] = job;
    const began = Date.now();
    try {
      await run();
    } catch (error) {
      album.failures.push(`${name}: ${String(error).split('\n')[0]}`);
    }
    console.log(`${total - jobs.length}/${total} ${name}, ${Math.round((Date.now() - began) / 1000)} s, ${album.count()} pictures`);
  }
}
await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 4) }, worker));
await album.finish(browser, `Taken ${new Date().toISOString().slice(0, 10)} from the built game with \`npm run review:shots -- <folder>\`. Names end in language and size. Drives are fed by a recorded careful driver, so no finger shows on the controls and pads do not look pressed; mistakes come from an accelerator held down. Headless Chromium on a computer, not a phone.`);
await browser.close();
await server.close();
console.log(`${album.count()} pictures in ${out}`);
for (const failure of album.failures) console.log(`not taken: ${failure}`);
