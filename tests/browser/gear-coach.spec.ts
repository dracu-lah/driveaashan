import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { Drive } from './pages/gear-coach.page.ts';

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/gear-coach.html`;
});

test.afterAll(() => server.close());

const SIZES = [
  { width: 640, height: 360 },
  { width: 844, height: 390 },
];
const LANGUAGES = ['en', 'ml'];

/** A change from 1 to 2, at the middle of each of its steps. */
const STEPS = { clutch: 0.12, gear: 0.4, half: 0.7, accelerator: 0.95 };
const up = (t: number, count = 1): Drive => ({ kind: 'up', from: 1, to: 2, t, count, gear: t > 0.6 ? 2 : 1 });
const DONE: Drive = { kind: null, t: 0 };

async function open(page: Page, query = ''): Promise<void> {
  const errors: string[] = [];
  page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?${query}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  expect(errors).toEqual([]);
}

const drive = (page: Page, patch: Drive) => page.evaluate((p) => window.coachDrive(p), patch);
const why = (page: Page) => page.evaluate(() => window.ui.coach.view().why);
const panel = (page: Page) => page.locator('.coach-panel');
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
const settle = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.effect?.getTiming().iterations === Infinity || a.finished)));

/** What the panel lies on or cuts off, and pedal names on top of each other. */
const faults = (page: Page) =>
  page.evaluate(() => {
    const shown = (e: Element) => (e as HTMLElement).checkVisibility({ visibilityProperty: true });
    const cover = (a: DOMRect, b: DOMRect) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    const found: string[] = [];
    const panel = document.querySelector('.coach-panel')!.getBoundingClientRect();
    if (panel.bottom > innerHeight || panel.right > innerWidth || panel.left < 0) found.push('panel leaves the screen');
    for (const part of document.querySelectorAll('.hud .control:not(.control-steer), .hud .pad, .hud-hint, .hud-speed, .mirror-frame[data-open]')) {
      if (shown(part) && cover(panel, part.getBoundingClientRect())) found.push(`covers ${part.getAttribute('class')}`);
    }
    const pedals = [...document.querySelectorAll('.coach-panel .coach-pedal')];
    // Malayalam names are 2 px smaller, or the three do not fit side by side.
    const least = document.querySelector('.vd-ui:lang(ml)') ? 14 : 16;
    if (pedals.some((e) => parseFloat(getComputedStyle(e).fontSize) < least)) found.push('a pedal name is too small');
    const names = pedals.map((e) => e.getBoundingClientRect());
    names.forEach((a, i) => {
      if (a.left < panel.left - 0.5 || a.right > panel.right + 0.5) found.push(`pedal name ${i} leaves the panel`);
      if (names.slice(i + 1).some((b) => cover(a, b))) found.push(`pedal name ${i} is under the next`);
    });
    const word = document.querySelector<HTMLElement>('.coach-word')!;
    if (word.scrollWidth > word.clientWidth) found.push(`"${word.textContent}" does not fit`);
    return found;
  });

for (const size of SIZES) {
  for (const lang of LANGUAGES) {
    for (const hand of ['right', 'left']) {
      test(`panel fits at ${size.width}x${size.height} in ${lang}, ${hand} handed`, async ({ page }) => {
        await page.setViewportSize(size);
        await open(page, `lang=${lang}&hand=${hand}`);
        for (const [name, t] of Object.entries(STEPS)) {
          await drive(page, up(t));
          await settle(page);
          await expect(panel(page)).toBeVisible();
          expect(await faults(page), name).toEqual([]);
          await shot(page, name);
        }
        await drive(page, DONE);
        const changes: Drive[] = [
          { kind: 'reverse', from: 0, to: -1, t: 0.4, count: 2, gear: 0 },
          { kind: 'stop', from: 2, to: 0, t: 0.6, count: 3, gear: 2, brake: 1 },
          { kind: 'stop', from: 2, to: 0, t: 0.95, count: 3, gear: 0, brake: 1 },
          { kind: null, gear: 5, brake: 0 },
          { kind: null, gear: 0, brake: 1 },
        ];
        for (const change of changes) {
          await drive(page, change);
          await settle(page);
          expect(await faults(page)).toEqual([]);
        }
        // A thumb on the panel reaches what is under it.
        const box = (await panel(page).boundingBox())!;
        const under = await page.evaluate(
          ([x, y]) => document.elementFromPoint(x, y)?.closest('.coach-panel') ?? null,
          [box.x + box.width / 2, box.y + box.height - 20],
        );
        expect(under).toBeNull();
        const wheel = (await page.locator('.hud-steer').boundingBox())!;
        expect(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('.hud-steer')), [wheel.x + wheel.width / 2, wheel.y + 8])).toBe(true);
      });
    }
  }
}

test('gives way, and never shows a change late', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page);
  let count = 0;
  for (const flag of ['intro', 'rewind', 'near', 'unprompted', 'ahead', 'zone']) {
    await drive(page, { flags: { [flag]: true } });
    expect(await why(page)).toBe(flag);
    await expect(panel(page)).toBeHidden();
    await drive(page, { flags: { [flag]: false } });
    await expect(panel(page)).toBeVisible();
  }
  await drive(page, { hud: { hint: { key: 'bend.slow_on_straight' } } });
  expect(await why(page)).toBe('hint');
  await drive(page, { hud: { hint: null } });
  await page.evaluate(() => window.ui.hud.look('leftMirror'));
  await drive(page, { hud: { time: 0.1 } });
  expect(await why(page)).toBe('look');
  await drive(page, { hud: { time: 30 } });

  await drive(page, { ...up(STEPS.clutch, ++count), flags: { near: true } });
  await drive(page, { ...up(STEPS.gear, count), flags: { near: false } });
  expect(await why(page)).toBe('late');
  await expect(panel(page)).toBeHidden();
  await drive(page, DONE);
  await expect(panel(page)).toBeVisible();
  expect(await page.evaluate(() => window.save.data.coached)).toEqual({});

  await page.setViewportSize({ width: 640, height: 340 });
  await drive(page, {});
  expect(await why(page)).toBe('short');
  await page.setViewportSize({ width: 360, height: 640 });
  await drive(page, {});
  expect(await why(page)).toBe('portrait');
  await page.setViewportSize(SIZES[0]);
  await page.evaluate(() => (document.documentElement.style.fontSize = '21px'));
  await drive(page, {});
  expect(await why(page)).toBe('bigText');
});

test('fades with learning, and the counts survive a reload', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page);
  const show = async (count: number) => {
    await drive(page, up(STEPS.gear, count));
    const seen = { visible: (await why(page)) === null, words: await panel(page).getAttribute('data-words') };
    await drive(page, DONE);
    return seen;
  };
  for (let n = 1; n <= 3; n++) expect(await show(n)).toEqual({ visible: true, words: '' });
  for (let n = 4; n <= 6; n++) expect(await show(n)).toEqual({ visible: true, words: null });
  expect((await show(7)).visible).toBe(false);
  expect(await page.evaluate(() => (window.save.save(), window.save.data.coached))).toEqual({ up: 6 });
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  expect(await page.evaluate(() => window.save.data.coached)).toEqual({ up: 6 });
  await drive(page, up(STEPS.gear, 1));
  expect(await why(page)).toBe('learned');

  await open(page, 'mode=always');
  await drive(page, up(STEPS.gear, 1));
  expect(await why(page)).toBeNull();
  await open(page, 'mode=off');
  expect(await why(page)).toBe('off');
  await open(page, 'box=manual');
  expect(await why(page)).toBe('manual');
});

test('with reduced motion a step is one still picture', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, 'motion=on');
  const picture = async (t: number, rpm: number) => {
    await drive(page, { ...up(t), rpm });
    await settle(page);
    return (await panel(page).screenshot()).toString('base64');
  };
  const first = await picture(0.3, 2400);
  expect(await picture(0.45, 1800)).toBe(first);
  expect(await picture(STEPS.half, 1500)).not.toBe(first);
});

for (const size of SIZES) {
  for (const lang of LANGUAGES) {
    test(`shows a change again, the lesson and the offer at ${size.width}x${size.height} in ${lang}`, async ({ page }) => {
      await page.setViewportSize(size);
      await open(page, `lang=${lang}`);
      const dialog = page.locator('.screen-coach');
      const inside = () =>
        page.evaluate(() => {
          const out: string[] = [];
          const body = document.querySelector('.screen-coach .screen-body')!;
          if (body.scrollHeight > body.clientHeight + 1) out.push('text is cut off');
          for (const e of document.querySelectorAll('.screen-coach .btn, .screen-coach .coach-window, .screen-coach .coach-text')) {
            const b = e.getBoundingClientRect();
            if (b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5 || b.left < -0.5 || b.top < -0.5) out.push(`${e.className} leaves`);
          }
          return out;
        });
      const rectIsWindow = () =>
        page.evaluate(() => window.ui.coach.view().rect!.width === document.querySelector('.coach-window .coach-picture')!.getBoundingClientRect().width);

      await drive(page, up(STEPS.gear));
      await drive(page, DONE);
      await page.evaluate(() => window.ui.showPause({ title: 'level.1_4.title', noted: [] }));
      await settle(page);
      await shot(page, 'pause');
      await page.locator('.screen-pause .btn').last().click();
      await expect(dialog).toBeVisible();
      await expect(page.locator('.hud')).toBeHidden();
      for (let step = 0; step < 4; step++) {
        await settle(page);
        expect(await inside()).toEqual([]);
        expect(await rectIsWindow()).toBe(true);
        await shot(page, `replay-${step}`);
        // A tap on the picture and the keyboard both step.
        if (step % 2) await page.locator('.coach-window').click();
        else await page.keyboard.press('Enter');
      }
      await page.getByRole('button').filter({ hasText: /slowly|പതുക്കെ/ }).click();
      await expect(page.locator('.coach-count')).toContainText('4', { timeout: 6000 });
      await page.keyboard.press('Escape');
      await expect(page.locator('.screen-pause')).toBeVisible();
      await page.evaluate(() => window.ui.close());

      await page.evaluate(() => window.ui.showControlsLesson(() => document.body.setAttribute('data-lesson', 'done')));
      for (let step = 0; step < 6; step++) {
        await settle(page);
        // No driving button shows through the large picture.
        for (const button of await page.locator('.hud .control').all()) await expect(button).toBeHidden();
        expect(await inside()).toEqual([]);
        await shot(page, `lesson-${step}`);
        await page.locator('.coach-next').click();
      }
      await expect(page.locator('body')).toHaveAttribute('data-lesson', 'done');
      await expect(dialog).toHaveCount(0);

      await page.evaluate(() => {
        window.save.data.settings.gearCoach = 'off';
        window.ui.showGearOffer(() => {});
      });
      await settle(page);
      await shot(page, 'offer');
      await page.locator('.screen-gearOffer .btn.primary').click();
      expect(await page.evaluate(() => window.save.data.settings.gearCoach)).toBe('learning');
    });
  }
}

for (const hand of ['right', 'left']) {
  test(`manual HUD: clutch pad and gear knob, ${hand} handed`, async ({ page }) => {
    await page.setViewportSize(SIZES[0]);
    await open(page, `box=manual&hand=${hand}`);
    await drive(page, { hud: { stalled: true } });
    await expect(page.locator('.hud-hint')).toContainText('Engine stopped');
    await settle(page);
    await shot(page, 'manual');
    const clashes = await page.evaluate(() => {
      const parts = [...document.querySelectorAll<HTMLElement>('.hud .control:not(.control-steer), .hud .pad, .hud-hint, .hud-speed')].filter((e) =>
        e.checkVisibility({ visibilityProperty: true }),
      );
      return parts.flatMap((a, i) => {
        const one = a.getBoundingClientRect();
        return parts
          .slice(i + 1)
          .filter((b) => {
            const two = b.getBoundingClientRect();
            return Math.min(one.right, two.right) - Math.max(one.left, two.left) > 0.5 && Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > 0.5;
          })
          .map((b) => `${a.className} / ${b.className}`);
      });
    });
    expect(clashes).toEqual([]);

    const gear = () => page.evaluate(() => window.input.read(1 / 60).gear);
    const knob = (await page.locator('.control-gearKnob').boundingBox())!;
    const x = knob.x + knob.width / 2;
    await page.mouse.click(x, knob.y + 10);
    expect(await gear()).toBe('up');
    await page.mouse.click(x, knob.y + knob.height - 10);
    expect(await gear()).toBe('down');
    await page.mouse.move(x, knob.y + knob.height - 10);
    await page.mouse.down();
    await page.mouse.move(x, knob.y + 20);
    await page.mouse.up();
    expect(await gear()).toBe('up');

    const pad = (await page.locator('.control-clutch').boundingBox())!;
    await page.mouse.move(pad.x + 50, pad.y + 50);
    await page.mouse.down();
    expect(await page.evaluate(() => window.input.read(1 / 60).clutch)).toBe(1);
    await page.mouse.up();
  });
}
