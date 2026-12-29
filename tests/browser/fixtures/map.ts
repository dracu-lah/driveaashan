/** What the specs of the title, the route map and the town page share. */
import { expect, type Page, test } from '@playwright/test';

export const SIZES = [{ width: 640, height: 360 }, { width: 360, height: 640 }];

export const ready = (page: Page) => expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
export const level = (page: Page) => page.evaluate('window.session.run.world.level.id');
export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
export const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });

/** A later visit of a player with these stars. */
export async function visit(page: Page, stars: Record<string, number>, lang: 'en' | 'ml' = 'en', more: object = {}, query = ''): Promise<void> {
  await page.addInitScript(
    (record) => void (localStorage.getItem('driveaashan.save') ?? localStorage.setItem('driveaashan.save', record)),
    JSON.stringify({ v: 1, lang, settings: {}, stars, seenVariants: {}, finishedScenes: {}, tripLeg: 0, ...more }),
  );
  await page.goto(`/?test${query}`);
  await ready(page);
}

/** Buttons that leave the screen, are too small to press, or cover each other. */
export const faults = (page: Page, parts: string) =>
  page.evaluate((selector) => {
    const found: string[] = [];
    const shown = [...document.querySelectorAll<HTMLElement>(selector)].filter((e) => e.getClientRects().length > 0);
    const name = (e: Element) => `${e.getAttribute('class')} "${e.textContent?.slice(0, 20)}"`;
    shown.forEach((a, i) => {
      const one = a.getBoundingClientRect();
      if (one.left < -1 || one.right > innerWidth + 1 || one.top < -1 || one.bottom > innerHeight + 1) found.push(`${name(a)} leaves the screen`);
      // A stop's flag stands beside its stone on purpose, so only its name can be cut.
      const words = a.querySelector('.tag') ?? a;
      if (words.scrollWidth > words.clientWidth + 1) found.push(`${name(a)} is cut`);
      for (const b of shown.slice(i + 1)) {
        const two = b.getBoundingClientRect();
        const x = Math.min(one.right, two.right) - Math.max(one.left, two.left);
        const y = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top);
        if (x > 1 && y > 1) found.push(`${name(a)} covers ${name(b)}`);
      }
    });
    return found;
  }, parts);

export const MAP = '.route-map header > *, .route-map .stop, .route-map .map-more, .route-map .strip';

/** Stop names that leave the screen or have anything over them, and stops too small to press. */
export const coveredNames = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const others = [...document.querySelectorAll('.route-map header > *, .route-map .stone, .route-map .tag, .route-map .flag, .route-map .map-more, .route-map .strip')];
    for (const stop of document.querySelectorAll<HTMLElement>('.route-map .stop')) {
      const name = stop.querySelector<HTMLElement>('.tag > span')!;
      const one = name.getBoundingClientRect();
      const { width, height } = stop.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`${name.textContent} is small to press`);
      if (one.left < 0 || one.right > innerWidth || one.top < 0 || one.bottom > innerHeight) found.push(`${name.textContent} leaves the screen`);
      if (name.scrollWidth > name.clientWidth + 1) found.push(`${name.textContent} is cut`);
      for (const other of others) {
        // Its own tag lies over its own stone, not under it.
        if (stop.contains(other)) continue;
        const two = other.getBoundingClientRect();
        const x = Math.min(one.right, two.right) - Math.max(one.left, two.left);
        const y = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top);
        if (x > 1 && y > 1) found.push(`${name.textContent} under ${other.getAttribute('class')} "${other.textContent?.slice(0, 20)}"`);
      }
    }
    // The header's buttons and the note stay whole and on the screen.
    const bars = [...document.querySelectorAll('.route-map header > *, .route-map .map-more, .route-map .strip')].filter((e) => e.getClientRects().length > 0);
    bars.forEach((a, i) => {
      const one = a.getBoundingClientRect();
      const name = `${a.getAttribute('class')} "${a.textContent?.slice(0, 20)}"`;
      if (one.left < -1 || one.right > innerWidth + 1 || one.top < -1 || one.bottom > innerHeight + 1) found.push(`${name} leaves the screen`);
      for (const b of bars.slice(i + 1)) {
        const two = b.getBoundingClientRect();
        if (Math.min(one.right, two.right) - Math.max(one.left, two.left) > 1 && Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > 1) found.push(`${name} covers "${b.textContent?.slice(0, 20)}"`);
      }
    });
    return found;
  });
