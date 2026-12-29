import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { CARDS, cardFacts, type CardId } from '../../src/friends/cards.ts';

export const SIZES = [
  { name: '640x360', width: 640, height: 360 },
  { name: '360x640', width: 360, height: 640 },
];
export const LANGS = [['English', 'en'], ['മലയാളം', 'ml']] as const;

export const text = (code: 'en' | 'ml') => {
  const lines = JSON.parse(readFileSync(`content/text/${code}/friends.json`, 'utf8')) as Record<string, { text: string }>;
  return (key: string): string => lines[`friends.t_${key}`]!.text;
};

export const sheet = (page: Page) => page.locator('.screen-friends');
export const press = (page: Page, name: string) => sheet(page).getByRole('button', { name }).first().click();

export const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });

export async function fits(page: Page): Promise<void> {
  const wide = await sheet(page).locator('.screen-body').evaluate((body) => body.scrollWidth - body.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  for (const button of await sheet(page).locator('.screen-actions .btn').all()) await expect(button).toBeInViewport({ ratio: 1 });
}

export function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

export async function firstVisit(page: Page, language: string): Promise<void> {
  await page.goto('/?test');
  await page.getByRole('button', { name: language }).click();
  await page.locator('.screen-ask .row').first().click();
}

/** A bad link leads to the panel by way of "Back". */
export async function panel(page: Page): Promise<void> {
  await page.goto('/?test#f1.pAAAA');
  await expect(sheet(page)).toBeVisible();
  await sheet(page).locator('.screen-actions .btn').first().click();
  await expect(sheet(page).locator('.friend-pick').first()).toBeVisible();
}

const frames = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));

/** Moves the car there a little each frame: the simulation cannot follow a jump. */
const carry = (page: Page, to: { x: number; z: number; heading: number }) =>
  page.evaluate(async (pose) => {
    const { player } = (window as unknown as { session: { run: { world: { player: typeof pose & { speed: number } } } } }).session.run.world;
    const from = { x: player.x, z: player.z, heading: player.heading };
    const turn = Math.atan2(Math.sin(pose.heading - from.heading), Math.cos(pose.heading - from.heading));
    const steps = Math.ceil(Math.hypot(pose.x - from.x, pose.z - from.z) / 0.5);
    for (let i = 1; i <= steps; i++) {
      const share = i / steps;
      Object.assign(player, { x: from.x + (pose.x - from.x) * share, z: from.z + (pose.z - from.z) * share, heading: from.heading + turn * share, speed: 0 });
      await new Promise(requestAnimationFrame);
    }
  }, to);

/** Puts the car in front of the bay, then in it, and pulls the handbrake. */
export async function park(page: Page, card: CardId): Promise<void> {
  const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
  const level = json(`content/levels/${CARDS[card].level}.json`);
  const roads = Object.fromEntries(level.roads.map((id: string) => [id, json(`roads/${id}.json`)]));
  const { bay, aim } = cardFacts(card, level, roads, 'small', 1);
  const at = (out: number) => ({
    x: bay!.x + (out - aim.middle!) * Math.sin(bay!.heading),
    z: bay!.z - (out - aim.middle!) * Math.cos(bay!.heading),
    heading: bay!.heading,
  });
  // The scene is built before the simulation takes its first step.
  await page.waitForFunction(() => 'session' in window && !(window as unknown as { stage: { busy: boolean } }).stage.busy);
  await expect(page.locator('.friend-stop')).toBeVisible();
  await page.keyboard.down('ArrowDown');
  await frames(page);
  await page.keyboard.up('ArrowDown');
  for (const pose of [at(7), at(0)]) await carry(page, pose);
  await frames(page);
  await page.keyboard.press('Space');
}
