/** The set of pictures: files with clear names, an index that says what each shows, and contact sheets. */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { measure, wait } from './page.ts';

export type Lang = 'en' | 'ml';
export interface Size {
  width: number;
  height: number;
}
export const PHONE: Size = { width: 640, height: 360 };
export const UPRIGHT: Size = { width: 360, height: 640 };
export const DESKTOP: Size = { width: 1280, height: 720 };

export interface Picture {
  group: string;
  file: string;
  lang: Lang;
  size: string;
  shows: string;
  how: string;
  faults: string[];
}

const PER_SHEET = 9;

function groups(list: Picture[], key: (p: Picture) => string): Map<string, Picture[]> {
  const found = new Map<string, Picture[]>();
  for (const p of list) found.set(key(p), [...(found.get(key(p)) ?? []), p]);
  return found;
}

export const sizeName = ({ width, height }: Size): string => `${width}x${height}`;

export function createAlbum(root: string) {
  const LIST = join(root, 'pictures.json');
  let pictures: Picture[] = [];
  const failures: string[] = [];

  /** Takes the screen as it stands, once in each size, and goes back to the first. */
  async function take(page: Page, group: string, name: string, lang: Lang, shows: string, how: string, sizes: Size[] = []): Promise<void> {
    const home = page.viewportSize()!;
    for (const size of [home, ...sizes]) {
      const other = size !== home;
      if (other) {
        await page.setViewportSize(size);
        await wait(page, 900);
      }
      const file = `${group}/${name}-${lang}-${sizeName(size)}.png`;
      mkdirSync(join(root, group), { recursive: true });
      await page.screenshot({ path: join(root, file) });
      pictures.push({ group, file, lang, size: sizeName(size), shows, how, faults: await measure(page) });
    }
    if (sizes.length) {
      await page.setViewportSize(home);
      await wait(page, 600);
    }
  }

  async function sheets(browser: Browser): Promise<Map<string, string>> {
    const on = new Map<string, string>();
    mkdirSync(join(root, 'sheets'), { recursive: true });
    const page = await browser.newPage({ deviceScaleFactor: 1.5 });
    // Pictures of one group, language and size side by side, in the order they were taken.
    const rows = groups(pictures, (p) => `${p.group}-${p.lang}-${p.size}`);
    for (const [key, list] of rows) {
      for (let at = 0; at * PER_SHEET < list.length; at++) {
        const some = list.slice(at * PER_SHEET, (at + 1) * PER_SHEET);
        const upright = some[0]!.size === sizeName(UPRIGHT);
        const width = upright ? 250 : 420;
        const columns = upright ? 5 : 3;
        const file = `sheets/${key}-${at + 1}.png`;
        writeFileSync(join(root, 'sheet.html'), `<meta charset="utf-8"><style>body{margin:8px;width:max-content;height:max-content;align-content:start;display:grid;grid-template-columns:repeat(${Math.min(columns, some.length)},${width}px);gap:8px;font:13px sans-serif;background:#fff}figure{margin:0}img{width:100%;display:block}</style>${some.map((p) => `<figure><img src="${p.file}"><figcaption>${p.file.split('/')[1]}</figcaption></figure>`).join('')}`);
        await page.goto(`file://${join(root, 'sheet.html')}`);
        await page.locator('body').screenshot({ path: join(root, file) });
        for (const p of some) on.set(p.file, file);
      }
    }
    await page.close();
    return on;
  }

  async function finish(browser: Browser, about: string): Promise<void> {
    // A run of a few jobs adds to the set that is there.
    const taken = new Set(pictures.map((p) => p.file));
    const before: Picture[] = existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : [];
    pictures = [...before.filter((p) => !taken.has(p.file) && existsSync(join(root, p.file))), ...pictures];
    pictures.sort((a, b) => a.file.localeCompare(b.file, 'en', { numeric: true }));
    writeFileSync(LIST, JSON.stringify(pictures));
    rmSync(join(root, 'sheets'), { recursive: true, force: true });
    const sheetOf = await sheets(browser);
    rmSync(join(root, 'sheet.html'), { force: true });
    const lines = ['# Pictures of the real game', '', about, ''];
    for (const [group, list] of groups(pictures, (p) => p.group)) {
      lines.push(`## ${group}`, '', '| Picture | Shows | How the player got there | Sheet |', '|---|---|---|---|');
      for (const p of list) lines.push(`| ${p.file} | ${p.shows} | ${p.how} | ${sheetOf.get(p.file)!.slice(7)} |`);
      lines.push('');
    }
    if (failures.length) lines.push('## Not taken', '', ...failures.map((f) => `- ${f}`), '');
    writeFileSync(join(root, 'index.md'), lines.join('\n'));
    const faults = pictures.filter((p) => p.faults.length);
    writeFileSync(join(root, 'measured.md'), ['# Measured by machine', '', 'Each line is a place to look at, not yet a fault.', '', ...faults.flatMap((p) => [`## ${p.file}`, ...p.faults.map((f) => `- ${f}`), ''])].join('\n'));
  }

  return { take, finish, failures, count: () => pictures.length };
}

export type Album = ReturnType<typeof createAlbum>;
