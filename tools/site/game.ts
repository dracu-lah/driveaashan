/**
 * How the recorder gets about the game. Every menu tap is in this file, so a
 * changed menu is mended here and nowhere else.
 */
import type { Browser, Page } from '@playwright/test';

export interface Size {
  width: number;
  height: number;
  scale?: number;
}

/** An upright phone, the size the gallery pictures are taken at. */
export const PHONE: Size = { width: 390, height: 700, scale: 2 };
/** The same phone on its side, where the game is played. */
export const SIDEWAYS: Size = { width: 844, height: 390, scale: 2 };

const WAIT = 60_000;

const NEW = { v: 1, lang: null, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0 };

export async function newPage(browser: Browser, size: Size, save?: object): Promise<Page> {
  const page = await browser.newPage({
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.scale ?? 2,
    hasTouch: true,
    isMobile: true,
  });
  // Full screen would change the size of the recording, and an upright phone would be asked to turn.
  const settings = { fullScreen: false, screen: 'held' };
  await page.addInitScript((data) => localStorage.setItem('driveaashan.save', data), JSON.stringify({ ...NEW, ...save, settings }));
  return page;
}

/** A player three lessons in, so the title leads to the route map with all its parts. */
export const RETURNING = { v: 1, lang: 'en', settings: {}, stars: { '1.1': 3, '1.2': 2, '1.3': 1 }, seenVariants: {}, finishedScenes: {}, tripLeg: 0 };

export const ready = (page: Page) => page.locator('#view[data-ready]').waitFor({ timeout: WAIT });
export const tap = (page: Page, name: string) => page.getByRole('button', { name }).click();

/** Opens `/play/` with the given query and picks English. */
export async function open(page: Page, origin: string, query = ''): Promise<void> {
  await page.goto(`${origin}/?test${query && `&${query}`}`);
  await tap(page, 'English');
  const car = page.locator('.screen-ask .row').first();
  if (await car.isVisible()) await car.click();
}

/** From the title of a returning player to the route map. */
export async function openMap(page: Page, origin: string): Promise<void> {
  await page.goto(`${origin}/?test`);
  await tap(page, 'Route map');
  await page.locator('.route-map .stop').first().waitFor({ timeout: WAIT });
}

/** From the route map through "More" to one exercise of the parking ground. */
export async function openParking(page: Page, origin: string, title: string): Promise<void> {
  await openMap(page, origin);
  await tap(page, 'More');
  await page.getByRole('button', { name: /^Parking/ }).click();
  await page.getByRole('button', { name: new RegExp(`^${title}`) }).click();
  await ready(page);
}

export async function openDrill(page: Page, origin: string, title: string): Promise<void> {
  await page.goto(`${origin}/?drill&test`);
  await tap(page, title);
  await ready(page);
}

export async function openQuestions(page: Page, origin: string): Promise<void> {
  await page.goto(`${origin}/?screen=quiz`);
  await tap(page, 'English');
  const next = page.locator('.screen-quiz .screen-actions .btn.primary');
  for (let i = 0; i < 4 && !(await page.locator('.quiz-option').first().isVisible()); i++) {
    await next.click();
    await page.waitForTimeout(300);
  }
}

export const driveTo = (page: Page, u: number) => page.waitForFunction(`window.session.run.progress.u > ${u}`, null, { timeout: 90_000 });
export const phase = (page: Page, name: string) => page.waitForFunction(`window.session.phase === "${name}"`, null, { timeout: 90_000 });

/** A level opened straight from its address, ready to drive. */
export async function openLevel(page: Page, origin: string, id: string): Promise<void> {
  await open(page, origin, `level=${id}`);
  await ready(page);
}

/** Recorded with the keyboard, shown as a phone would look: without the key names. */
export const hideKeys = (page: Page) => page.addStyleTag({ content: '.control::after, .pad::after { display: none !important }' });
