/** The about and erase parts of settings in the built game, and the end of the chapter. */
import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { createI18n } from '../../src/app/i18n.ts';
import { readTexts } from '../../tools/text/check.ts';
import { privacySuffix } from '../../src/app/privacyText.ts';
import { counting, recording } from './counting.ts';

const SIZES = [
  { width: 640, height: 360 },
  { width: 360, height: 640 },
];
const LANGUAGES = ['en', 'ml'] as const;
const { texts } = readTexts();
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });

async function settings(page: Page, lang: 'en' | 'ml'): Promise<void> {
  await page.addInitScript(
    (record) => void localStorage.setItem('driveaashan.save', record),
    JSON.stringify({ v: 1, lang, settings: {}, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0 }),
  );
  await page.goto('/?test');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30_000 });
  await page.getByRole('button', { name: createI18n(lang, texts).t('ui.settings') }).click();
  await expect(page.locator('.screen-settings')).toBeVisible();
}

for (const size of SIZES) {
  for (const lang of LANGUAGES) {
    const i18n = createI18n(lang, texts);

    test(`about screens open offline at ${size.width} in ${lang}`, async ({ page, context }) => {
      await page.setViewportSize(size);
      await settings(page, lang);
      await context.setOffline(true);
      const about = page.locator('.screen-about');
      const open = async (topic: string) => {
        await page.getByRole('button', { name: i18n.t(`about.${topic}`), exact: true }).click();
        await expect(about.getByRole('button', { name: i18n.t('ui.back') })).toBeVisible();
      };
      const close = async () => {
        await page.keyboard.press('Escape');
        await expect(about).toHaveCount(0);
      };
      for (const [topic, text] of [
        ['limits', i18n.t('limits.feel')],
        ['credits', 'CC BY 4.0'],
        ['map', 'OpenStreetMap contributors'],
        ['licences', 'Copyright (C) 2026'],
      ]) {
        await open(topic);
        await expect(about).toContainText(text);
        await expect(about.getByRole('alert')).toHaveCount(0);
        await shot(page, `${topic}-${lang}-${size.width}`);
        if (topic === 'licences') {
          await about.getByText('LICENSE', { exact: true }).click();
          await expect(about).toContainText('GNU AFFERO GENERAL PUBLIC LICENSE');
          await expect(about.locator('summary', { hasText: 'solid-js' }).first()).toBeAttached();
        }
        await close();
      }
      await page.getByRole('button', { name: i18n.t('about.privacy'), exact: true }).click();
      await expect(page.locator('.screen-privacy')).toContainText(i18n.t(`privacy.short${privacySuffix(counting(), recording())}`));
    });

    test(`settings and the erase question fit at ${size.width} in ${lang}`, async ({ page }) => {
      await page.setViewportSize(size);
      await settings(page, lang);
      await expect(page.locator('input[name="voice"], input[name="voiceVolume"]')).toHaveCount(0);
      await expect(page.locator('input[name="gearCoach"][value="off"]')).toBeChecked();
      await page.getByRole('button', { name: i18n.t('save.erase'), exact: true }).click();
      const keep = page.getByRole('button', { name: i18n.t('save.keep'), exact: true });
      const yes = page.getByRole('button', { name: i18n.t('settings.erase_yes'), exact: true });
      await yes.scrollIntoViewIfNeeded();
      await shot(page, `erase-${lang}-${size.width}`);
      const [a, b] = [(await keep.boundingBox())!, (await yes.boundingBox())!];
      const overlap = Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) && Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y);
      expect(overlap).toBe(false);
      for (const box of [a, b]) expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    });
  }
}

for (const lang of LANGUAGES) {
  test(`settings keep words whole and switches beside their names at 640 in ${lang}`, async ({ page }) => {
    await page.setViewportSize(SIZES[0]);
    await settings(page, lang);
    const faults = await page.evaluate(() => {
      const found: string[] = [];
      const screen = document.querySelector('.screen-settings')!;
      const buttons = [...screen.querySelectorAll<HTMLElement>('.btn')].filter((b) => b.getClientRects().length > 0);
      for (const button of buttons) {
        const box = button.getBoundingClientRect();
        if (box.left < 0 || box.right > innerWidth || Math.round(box.height) < 48) found.push(`${button.textContent} does not fit: ${JSON.stringify(box)}`);
        const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const word of node.textContent!.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) found.push(`${word[0]} is broken`);
          }
        }
      }
      const widths = new Set([...screen.querySelectorAll('.btn')].filter((b) => b.parentElement!.children.length > 2).map((b) => Math.round(b.getBoundingClientRect().width)));
      if (widths.size > 1) found.push(`about buttons are ${[...widths].join(' and ')} wide`);
      for (const row of screen.querySelectorAll('.switch')) {
        const [name, input] = [row.querySelector('span')!.getBoundingClientRect(), row.querySelector('input')!.getBoundingClientRect()];
        if (input.top >= name.bottom) found.push(`${row.textContent} drops its switch`);
      }
      return found;
    });
    await shot(page, `settings-${lang}`);
    expect(faults).toEqual([]);
    await expect(page.locator('input[name="splitBrakes"]')).toHaveCount(0);
  });

  test(`a computer gets larger menus in ${lang}`, async ({ page }) => {
    const size = () => page.locator('.screen-settings .btn').last().evaluate((b) => parseFloat(getComputedStyle(b).fontSize));
    await page.setViewportSize({ width: 844, height: 720 });
    await settings(page, lang);
    const phone = await size();
    await page.setViewportSize({ width: 1280, height: 720 });
    expect(await size()).toBeCloseTo(phone * 1.25, 0);
    await shot(page, `settings-wide-${lang}`);
  });
}

test.describe('the end of the chapter and of a parking level', () => {
  // The test page is not part of the built game, so it has its own dev server.
  let server: ViteDevServer;
  test.beforeAll(async () => {
    server = await createServer({ server: { port: 0 }, logLevel: 'error' });
    await server.listen();
  });
  test.afterAll(() => server.close());

  for (const size of SIZES) {
    for (const lang of LANGUAGES) {
      const i18n = createI18n(lang, texts);
      test(`end card at ${size.width} in ${lang}`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(`${server.resolvedUrls!.local[0]}tests/browser/pages/ui.html?lang=${lang}`);
        await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
        const show = (level: string, title: string) =>
          page.evaluate(
            ([level, title]) => {
              const got = { got: true };
              window.ui.showResults({ headline: `level.${level}.done`, title, stars: { finished: got, safe: got, careful: got }, limit: `level.${level}.limit` });
            },
            [level, title],
          );
        const card = page.locator('.screen-results');
        await show('1_6', 'level.1_6.title');
        await expect(card).toContainText(i18n.t('level.1_6.done'));
        for (const key of ['not_here', 'licence', 'next_stop']) await expect(card).toContainText(i18n.t(`level.1_6.${key}`));
        await shot(page, `chapter-end-${lang}-${size.width}`);
        await card.getByText(i18n.t('level.1_6.next_stop')).scrollIntoViewIfNeeded();
        await shot(page, `chapter-end-bottom-${lang}-${size.width}`);
        const missing = { got: false, note: 'results.no_rewind' };
        await page.evaluate((missed) => {
          window.ui.showResults({
            headline: 'level.park_1.done',
            title: 'level.park_1.title',
            stars: { finished: { got: true }, safe: missed, careful: missed },
            limit: 'level.park_1.limit',
            help: ['path'],
            canPractise: true,
          });
        }, missing);
        await shot(page, `few-stars-${lang}-${size.width}`);
        await expect(card.getByText(i18n.t('results.no_rewind'))).toHaveCount(1);
        const body = (await card.locator('.screen-body').boundingBox())!;
        const sentence = (await card.locator('.practise').boundingBox())!;
        expect(sentence.y + sentence.height).toBeLessThanOrEqual(body.y + body.height);
        await expect(card.getByText(i18n.t('level.park_1.limit'))).toBeHidden();
        await card.getByText(i18n.t('results.more'), { exact: true }).click();
        await expect(card.getByText(i18n.t('level.park_1.limit'))).toBeVisible();
        await expect(card).not.toContainText(i18n.t('results.help', { list: i18n.t('help.path') }));
        for (let n = 1; n <= 6; n++) {
          await show(`park_${n}`, `level.park_${n}.title`);
          await expect(card).toContainText(i18n.t(`level.park_${n}.done`));
          await expect(card).not.toContainText(i18n.t('level.1_6.next_stop'));
        }
        await shot(page, `park-end-${lang}-${size.width}`);
      });
    }
  }
});
