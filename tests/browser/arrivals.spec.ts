/** A link that arrives: its gearbox, a drive or a contest already on screen, and questions. */
import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { CARDS, cardFacts } from '../../src/friends/cards.ts';
import { writeLink } from '../../src/friends/link.ts';
import { createRecorder } from '../../src/friends/path.ts';
import { errorsOf, firstVisit, fits, panel, press, sheet, shot, text } from './friends.ts';

const t = text('en');
const SAVE = 'driveaashan.save';

function bay(gearbox: 'auto' | 'manual'): string {
  const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
  const level = json(`content/levels/${CARDS.reverseBay.level}.json`);
  const roads = Object.fromEntries(level.roads.map((id: string) => [id, json(`roads/${id}.json`)]));
  const { ground, fingerprint } = cardFacts('reverseBay', level, roads, 'small', 1);
  const { start } = ground;
  const recorder = createRecorder(start);
  recorder.add({ ...start, x: start.x + Math.sin(start.heading), z: start.z - Math.cos(start.heading) });
  return writeLink({
    kind: 'run', card: 'reverseBay', seed: 1, vehicle: 'small', gearbox, fingerprint, nickname: 3,
    touches: [], looked: [], points: recorder.way().points,
  })!;
}

const arrive = (page: Page, fragment: string) => page.evaluate((hash) => void (location.hash = hash), fragment);
const gearbox = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).settings.gearbox as string, SAVE);
const stopHere = (page: Page) => page.locator('.friend-stop');

test('the controls follow the link, and the saved gearbox stays', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 640, height: 360 });
  const errors = errorsOf(page);
  await firstVisit(page, 'English');
  await panel(page);
  expect(await gearbox(page)).toBe('auto');
  await arrive(page, bay('manual'));
  await press(page, t('try'));
  await expect(page.locator('.control-clutch')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.control-gear')).toHaveCount(0);
  await shot(page, 'manual-link');
  expect(await gearbox(page)).toBe('auto');

  // In the middle of that drive another link asks first.
  await page.keyboard.down('ArrowDown');
  await page.waitForFunction(() => (window as unknown as { session: { phase: string } }).session.phase === 'driving');
  await page.keyboard.up('ArrowDown');
  await arrive(page, bay('auto'));
  await expect(sheet(page)).toContainText(t('ask_line'));
  await fits(page);
  await shot(page, 'ask');
  await press(page, t('carry_on'));
  await expect(sheet(page)).toHaveCount(0);
  await expect(stopHere(page)).toBeVisible();
  await arrive(page, bay('auto'));
  await press(page, t('open'));
  await expect(sheet(page)).toContainText(t('first_counts'));
  await expect(stopHere(page)).toHaveCount(0);
  await press(page, t('try'));
  await expect(page.locator('.control-gear')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.control-clutch')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a contest a link broke off can be carried on', async ({ page }) => {
  test.setTimeout(200_000);
  await page.setViewportSize({ width: 360, height: 640 });
  await firstVisit(page, 'English');
  await panel(page);
  await press(page, t('turns'));
  await press(page, t('next'));
  await press(page, t('card_reverseBay'));
  await expect(sheet(page).locator('.friend-hold')).toBeVisible();
  await arrive(page, '#f0.pAAAA');
  await expect(sheet(page)).toContainText(t('bad_old'));
  await sheet(page).locator('.screen-actions .btn').first().click();
  await fits(page);
  await shot(page, 'resume');
  await press(page, t('resume'));
  await expect(sheet(page).locator('.friend-hold')).toBeVisible();
});

test('questions are sent, and the answers shown after ones own', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 640, height: 360 });
  const errors = errorsOf(page);
  const quiz = page.locator('.screen-quiz');
  const primary = quiz.locator('.screen-actions .btn.primary');
  const answer = async () => {
    for (let at = 0; at < 5; at++) {
      await quiz.locator('.quiz-option').first().click();
      await primary.click();
      await expect(quiz.locator('.quiz-reason')).toBeVisible();
      if (!at) await shot(page, `reveal-${await quiz.locator('.quiz-who').count()}`);
      await primary.click();
    }
  };
  await firstVisit(page, 'English');
  await panel(page);
  await press(page, 'Road questions');
  await quiz.getByRole("button", { name: /^Remove/ }).first().click();
  await primary.click();
  await answer();
  await shot(page, 'quiz-end');
  await quiz.getByRole('button', { name: t('send_these') }).click();
  await fits(page);
  await shot(page, 'quiz-send');
  const url = (await sheet(page).locator('textarea').inputValue()).split(' ').at(-1)!;
  await arrive(page, url.slice(url.indexOf('#')));
  await shot(page, 'quiz-invite');
  await press(page, t('try'));
  await answer();
  await expect(quiz).toContainText('Together');
  await shot(page, 'quiz-both');
  expect(errors).toEqual([]);
});
