/** How a picture job gets about the game: a visit, a level, a drive watched step by step. */
import type { Browser, Page } from '@playwright/test';
import { DESKTOP, type Album, type Lang, type Size } from './album.ts';
import { PARKING } from './drives.ts';
import { advance, hold, install, moment, wait, type Moment } from './page.ts';

export const SAVE_KEY = 'driveaashan.save';
export const LANGS: Lang[] = ['en', 'ml'];
export const SETTLE = 800;
export const SECOND = 60;

export type Job = [name: string, run: () => Promise<void>];

interface Visit {
  lang: Lang | null;
  size: Size;
  stars?: Record<string, number>;
  settings?: Record<string, unknown>;
  opened?: boolean;
  query?: string;
}

export const ready = (page: Page) => page.locator('canvas#view[data-ready]').waitFor({ state: 'attached', timeout: 60_000 });
export const board = (page: Page, at: number) => page.locator('.title-screen .btn').nth(at);
export const slug = (text: string): string => text.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

export async function settled(page: Page): Promise<void> {
  await ready(page);
  await hold(page);
  // The camera comes down from above into each new road.
  await wait(page, 1600);
}

/** Leaves the finished pass, or the finished level for its results. */
export async function carryOn(page: Page): Promise<void> {
  await page.evaluate(() => (window as any).session.on({ type: 'offer', offer: 'carryOn' }));
}

export const act = (page: Page, action: string) => page.evaluate((name) => (window as any).session.on({ type: 'rewind', action: name }), action);

/** What the moment teaches, in words for the index. */
export const tells = (m: Moment, lastHint: string | null): string =>
  [
    m.phase === 'done' ? 'the end of the part' : m.phase === 'card' ? 'the mistake card' : `driving at ${m.kmh} km/h`,
    m.hint && m.hint !== lastHint ? `line \`${m.hint}\`` : '',
    m.glow ? `${m.glow} glows` : '',
    m.near ? 'someone close ahead' : '',
  ].filter(Boolean).join(', ');

/** Drives one pass and takes a picture whenever something new is on screen. `rolled`: a clean pass went on by itself. */
export async function drivePass(page: Page, limit: number, onNew: (m: Moment, last: string | null) => Promise<void>): Promise<Moment> {
  let last: string | null = null;
  let left = limit;
  const { scene } = await moment(page);
  for (;;) {
    const m = await advance(page, Math.min(left, 10 * SECOND));
    left -= m.steps;
    if (m.scene !== scene) return { ...m, phase: 'rolled' };
    if (m.phase === 'done' || m.phase === 'card') {
      await wait(page, SETTLE + 400);
      await onNew(m, last);
      return m;
    }
    if (left <= 0) return m;
    if (m.changed && ['driving', 'watching'].includes(m.phase) && (m.hint !== last || m.glow || m.near)) {
      await wait(page, SETTLE);
      await onNew(m, last);
    }
    last = m.hint;
  }
}

/** Pictures of a long list, one screen at a time from the second. */
export async function scrollThrough(page: Page, selector: string, take: (part: number) => Promise<void>): Promise<void> {
  const body = page.locator(selector);
  for (let part = 2; part < 9; part++) {
    const moved = await body.evaluate((e) => {
      const before = e.scrollTop;
      e.scrollTop += e.clientHeight * 0.85;
      return e.scrollTop - before > 8;
    });
    if (!moved) return;
    await wait(page, 200);
    await take(part);
  }
}

/** Full screen would change the size of the pictures, and an upright phone would be asked to turn. */
const STILL = { fullScreen: false, screen: 'held' };

export function createKit(browser: () => Browser, album: Album, port: number) {
  /** A visit of a player whose phone holds this progress. */
  async function visit({ lang, size, stars = {}, settings = {}, opened = false, query = '' }: Visit): Promise<Page> {
    const desk = size === DESKTOP;
    const context = await browser().newContext({
      viewport: size, deviceScaleFactor: desk ? 1 : 2, hasTouch: !desk, isMobile: !desk, baseURL: `http://localhost:${port}`, serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => album.failures.push(`page error: ${error.message}`));
    await install(page);
    if (lang) {
      await page.addInitScript(
        ([key, record]) => void (localStorage.getItem(key!) ?? localStorage.setItem(key!, record!)),
        [SAVE_KEY, JSON.stringify({ v: 2, lang, settings: { ...STILL, ...settings }, stars, opened, seenVariants: {}, finishedScenes: {}, tripLeg: 0, glovebox: {}, seenCards: [], picture: { quality: 'medium', ratio: 2 } })],
      );
    }
    await page.goto(`/?test${query}`);
    await ready(page);
    await wait(page, SETTLE);
    return page;
  }

  /** `card` sees the level's card on the map before it is driven. */
  async function openLevel(page: Page, id: string, card?: () => Promise<void>): Promise<void> {
    await board(page, 1).click();
    if (PARKING.includes(id)) {
      await page.locator('.map-more').click();
      // Parking is third from the end; the rows above it come and go with progress.
      await page.locator('.screen-more .row').nth(-3).click();
      await page.locator('.screen-more .row').nth(PARKING.indexOf(id)).click();
    } else {
      if (id.startsWith('town.')) await page.locator('.route-map .page').click();
      await page.locator('.stop').nth(Number(id.split('.')[1]) - 1).click();
      if (card) {
        await wait(page, 400);
        await card();
      }
      await page.locator('.screen-level .btn.primary').click();
    }
    await page.waitForFunction((level) => {
      const { id: now } = (window as any).session.run.world.level;
      return level.startsWith('town.') ? now === level : now !== '1.1' || level === '1.1';
    }, id);
    await settled(page);
  }

  return { visit, openLevel };
}

export type Kit = ReturnType<typeof createKit>;
