/** What is filmed. Each scene opens the game afresh, so one can be filmed alone. */
import type { Browser, Page } from '@playwright/test';
import { endFilm, startFilm, still } from './film.ts';
import * as game from './game.ts';

export interface Shoot {
  browser: Browser;
  /** The built game's address. */
  origin: string;
  /** Scratch folder for the PNG frames. */
  frames: string;
}

/** Gallery pictures are all one size. */
const CARD = 540;

async function photo(shoot: Shoot, name: string, take: (page: Page) => Promise<unknown>, save?: object): Promise<void> {
  const page = await game.newPage(shoot.browser, game.PHONE, save);
  await take(page);
  await still(page, shoot.frames, name, CARD);
  await page.close();
}

const holdFor = async (page: Page, key: string, ms: number) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
};

/** The blind bend taken too fast, up to the card that explains it. */
async function bend(shoot: Shoot): Promise<number> {
  const page = await game.newPage(shoot.browser, game.SIDEWAYS);
  await game.openLevel(page, shoot.origin, '1.4');
  await game.hideKeys(page);
  const film = await startFilm(page, shoot.frames, 'bend', 768);
  await page.keyboard.down('KeyW');
  await game.driveTo(page, 25);
  await page.keyboard.press('KeyV');
  await page.locator('.screen-rewind').waitFor({ timeout: 90_000 });
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(3000);
  const seconds = await endFilm(film, shoot.frames, 'bend', 768);
  await still(page, shoot.frames, 'mistake', 1280);
  await page.close();
  return seconds;
}

/** The town's zebra crossing: brake at the stripes, let the walker over, move off. */
async function town(shoot: Shoot): Promise<number> {
  const page = await game.newPage(shoot.browser, game.SIDEWAYS);
  await game.openLevel(page, shoot.origin, 'town.4');
  await game.hideKeys(page);
  const film = await startFilm(page, shoot.frames, 'town', 768);
  await page.keyboard.down('KeyW');
  await game.driveTo(page, 124);
  await page.keyboard.up('KeyW');
  // Short presses: a held key brakes hard enough to squeal.
  for (let i = 0; i < 60 && (await page.evaluate<number>('window.session.run.world.player.speed')) > 0.1; i++) {
    await holdFor(page, 'KeyS', 300);
    await page.waitForTimeout(80);
  }
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(7000);
  await page.keyboard.up('KeyS');
  await holdFor(page, 'KeyW', 3500);
  const seconds = await endFilm(film, shoot.frames, 'town', 768, 0.5);
  await page.close();
  return seconds;
}

/** Stopped on the hill: the car rolls back until the clutch bites and the handbrake goes. */
async function hill(shoot: Shoot): Promise<number> {
  const page = await game.newPage(shoot.browser, game.SIDEWAYS);
  await game.openDrill(page, shoot.origin, 'Stop and start on a hill');
  await game.hideKeys(page);
  const film = await startFilm(page, shoot.frames, 'hill', 768);
  await page.waitForTimeout(800);
  // The clutch is worked by the thumb, so the pad is held just at the bite.
  const pad = (await page.locator('.control-clutch').boundingBox())!;
  const x = pad.x + pad.width / 2;
  const low = pad.y + pad.height - 6;
  await page.mouse.move(x, low);
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(500);
  for (let up = 2; up <= 84; up += 2) await page.mouse.move(x, low - up);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1200);
  await page.keyboard.press('Space');
  for (let up = 86; up <= 110; up += 2) {
    await page.mouse.move(x, low - up);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(4000);
  await page.keyboard.up('KeyW');
  await page.mouse.up();
  const seconds = await endFilm(film, shoot.frames, 'hill', 768, 0.3);
  await page.close();
  return seconds;
}

/**
 * From the driver's seat, just before the bank that hides the bend: the car and
 * what cannot be seen are in one picture. Without the controls. Returns the wide
 * PNG, for the share pictures.
 */
export async function heroes(shoot: Shoot): Promise<string> {
  let wide = '';
  for (const [name, size, width] of [
    ['hero-tall', { width: 640, height: 360, scale: 2 }, 780],
    ['hero-wide', { width: 1440, height: 700, scale: 1.25 }, 1600],
  ] as const) {
    const page = await game.newPage(shoot.browser, size);
    await game.openLevel(page, shoot.origin, '1.4');
    await page.keyboard.down('KeyW');
    await game.driveTo(page, 148);
    await page.addStyleTag({ content: '.vd-ui { visibility: hidden }' });
    wide = await still(page, shoot.frames, name, width);
    await page.close();
  }
  return wide;
}

/** The driver's seat, with the controls, as played: held sideways, or upright. */
async function driver(shoot: Shoot): Promise<void> {
  for (const [name, size, width] of [
    ['driver', game.SIDEWAYS, 1280],
    ['driver-tall', { width: 390, height: 620, scale: 2 }, 780],
  ] as const) {
    const page = await game.newPage(shoot.browser, size);
    await game.open(page, shoot.origin);
    await game.ready(page);
    await game.hideKeys(page);
    await page.keyboard.down('KeyW');
    await game.driveTo(page, 40);
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(800);
    await page.keyboard.up('KeyW');
    // The line names the keys this was driven with; a phone has none.
    await page.addStyleTag({ content: '.hud-hint { visibility: hidden }' });
    await still(page, shoot.frames, name, width);
    await page.close();
  }
}

/** The same mistake card on an upright phone, where its words can be read. */
async function mistake(shoot: Shoot): Promise<void> {
  const page = await game.newPage(shoot.browser, game.PHONE);
  await game.openLevel(page, shoot.origin, '1.4');
  await page.keyboard.down('KeyW');
  await page.locator('.screen-rewind').waitFor({ timeout: 90_000 });
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(2500);
  await still(page, shoot.frames, 'mistake-tall', 780);
  await page.close();
}

async function onTheRoad(page: Page, ms: number): Promise<void> {
  await game.ready(page);
  await game.hideKeys(page);
  await holdFor(page, 'KeyW', ms);
}

/** The gallery: one upright picture of each thing to do. */
const gallery: Record<string, (shoot: Shoot) => Promise<void>> = {
  map: (s) =>
    photo(s, 'game-map', async (page) => {
      await game.openMap(page, s.origin);
      await page.waitForTimeout(800);
    }, game.RETURNING),
  busy: (s) =>
    photo(s, 'game-busy', async (page) => {
      await game.open(page, s.origin, 'busy&seed=1&scene=walkers');
      await onTheRoad(page, 3500);
    }),
  stop: (s) =>
    photo(s, 'game-stop', async (page) => {
      await game.open(page, s.origin, 'busy&seed=1&scene=fastBus');
      await game.ready(page);
      await page.keyboard.down('KeyW');
      await game.phase(page, 'stop');
      await page.keyboard.up('KeyW');
      // The talk waits for a tap after each line, and takes none in its first moment.
      await page.waitForTimeout(1200);
      await game.tap(page, 'Next');
      await page.locator('.screen-stop').getByText('Chetta!', { exact: false }).first().waitFor({ timeout: 30_000 });
      await page.waitForTimeout(800);
    }),
  parking: (s) =>
    photo(s, 'game-parking', async (page) => {
      await game.openParking(page, s.origin, 'Park on a slope');
      await onTheRoad(page, 1200);
      await page.waitForTimeout(500);
    }, game.RETURNING),
  scooter: (s) =>
    photo(s, 'game-scooter', async (page) => {
      await game.open(page, s.origin, 'ride=scooter');
      await onTheRoad(page, 3000);
    }),
  questions: (s) =>
    photo(s, 'game-questions', async (page) => {
      await game.openQuestions(page, s.origin);
      await page.waitForTimeout(800);
    }),
};

/** Films that the page's `VideoObject` needs the length of. */
export const FILMS = { bend, hill, town };
export const STILLS: Record<string, (shoot: Shoot) => Promise<void>> = { driver, mistake, ...gallery };
