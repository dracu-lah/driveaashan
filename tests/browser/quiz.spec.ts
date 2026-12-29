import { expect, type Page, test } from '@playwright/test';
import words from '../../content/text/ml/quiz.json' with { type: 'json' };

const SIZES = [
  { name: '640x360', width: 640, height: 360 },
  { name: '360x640', width: 360, height: 640 },
];

async function open(page: Page, lang: 'English' | 'മലയാളം'): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?screen=quiz');
  await page.getByRole('button', { name: lang }).click();
  await expect(page.locator('.quiz-setup')).toBeVisible();
  return errors;
}

/** Nothing sticks out sideways, and the next step is on screen. */
async function fits(page: Page): Promise<void> {
  const wide = await page.locator('.screen-quiz .screen-body').evaluate((body) => body.scrollWidth - body.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await expect(page.locator('.screen-quiz .screen-actions .btn.primary')).toBeInViewport({ ratio: 1 });
}

/** What a random round may show: the two longest names, and the questions with the longest words. */
async function longest(page: Page): Promise<void> {
  // Ids into content/friends/names.json, then numbers of content/text/ml/quiz.json.
  const names = ['അമ്മിക്കല്ല്', 'ഇഡ്ഡലിത്തട്ട്'];
  await page.locator('.quiz-seat .badge').evaluateAll((badges, names) => badges.forEach((badge, i) => (badge.lastChild!.textContent = names[i]!)), names);
  await expect(page.locator('.quiz-long')).toBeInViewport({ ratio: 1 });
  await primary(page).click();
  await primary(page).click();
  await expect(page.locator('.quiz-card.pictured')).toBeVisible();
  for (const n of [11, 20, 26]) {
    const line = (part: string) => (words as Record<string, { text: string }>)[`quiz.${n}.${part}`]!.text;
    await page.locator('.quiz-words h2').evaluate((h2, text) => (h2.textContent = text), line('q'));
    await page.locator('.quiz-option span').evaluateAll((spans, texts) => spans.forEach((span, i) => (span.textContent = texts[i]!)), ['a', 'b', 'c'].map(line));
    for (const option of await options(page).all()) await expect(option).toBeInViewport({ ratio: 1 });
  }
}

test('the longest names and questions stay whole, ml 640x360', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await open(page, 'മലയാളം');
  // A question with a picture has the least room for its words.
  await page.evaluate(() => Math.random = () => 0);
  await longest(page);
});

const shot = async (page: Page, name: string) => {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.effect?.getTiming().iterations === Infinity || a.finished.catch(() => a))));
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
};
const primary = (page: Page) => page.locator('.screen-quiz .screen-actions .btn.primary');
const options = (page: Page) => page.locator('.quiz-option');

for (const size of SIZES) {
  for (const [lang, code] of [['English', 'en'], ['മലയാളം', 'ml']] as const) {
    test(`two play five questions, ${code} ${size.name}`, async ({ page }) => {
      // Ten turns with pictures: slow on a busy computer.
      test.setTimeout(120_000);
      await page.setViewportSize(size);
      const errors = await open(page, lang);
      const tag = `${code}-${size.name}`;
      await fits(page);
      await shot(page, `setup-${tag}`);
      if (size.height <= 440) await expect(page.locator('.quiz-long')).toBeInViewport({ ratio: 1 });
      await primary(page).click();
      for (let at = 0; at < 5; at++) {
        for (let player = 0; player < 2; player++) {
          await expect(page.locator('.quiz-pass')).toBeVisible();
          await expect(page.locator('.quiz-who, .quiz-why, .quiz-option')).toHaveCount(0);
          if (!at && !player) await shot(page, `pass-${tag}`);
          await primary(page).click();
          await expect(primary(page)).toBeDisabled();
          // Nothing shows who chose what, or what is right.
          await expect(page.locator('.quiz-who, .quiz-why, .quiz-option.answer, .quiz-option.selected')).toHaveCount(0);
          await options(page).nth(player).click();
          // All three choices stand above the buttons.
          await page.locator('.screen-quiz .screen-body').evaluate((body) => (body.scrollTop = 0));
          if (size.height <= 440) for (const option of await options(page).all()) await expect(option).toBeInViewport({ ratio: 1 });
          if (!at && !player) await shot(page, `ask-${tag}`);
          await fits(page);
          await primary(page).click();
        }
        await expect(page.locator('.quiz-why')).toHaveCount(1);
        await expect(page.locator('.quiz-why .mark')).toHaveCount(1);
        await expect(page.locator('.quiz-option.answer')).toHaveCount(1);
        // The answer and the reason are read without scrolling in the lying layout.
        if (size.width > size.height && code === 'en') await expect(page.locator('.quiz-why p')).toBeInViewport({ ratio: 0.5 });
        await fits(page);
        await shot(page, `reveal${at}-${tag}`);
        await primary(page).click();
      }
      await expect(page.locator('.quiz-total')).toBeVisible();
      await fits(page);
      await shot(page, `end-${tag}`);
      expect(errors).toEqual([]);
    });
  }
}

test('one plays with keys, and a reload goes on', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors = await open(page, 'English');
  await page.locator('.quiz-remove').first().press('Enter');
  await expect(page.locator('.quiz-seat')).toHaveCount(1);
  await primary(page).press('Enter');
  await expect(options(page).first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(options(page).nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await primary(page).press('Enter');
  const answer = await page.locator('.quiz-words h2').textContent();
  await page.reload();
  await expect(page.locator('.quiz-why')).toBeVisible();
  await expect(page.locator('.quiz-words h2')).toHaveText(answer!);
  await primary(page).click();
  await page.keyboard.press('3');
  await expect(options(page).nth(2)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('.quiz-total')).toContainText('of 1');
  await page.keyboard.press('Escape');
  await expect(page.locator('.quiz-setup')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.screen-quiz')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a round plays with a controller alone', async ({ page }) => {
  await page.addInitScript(() => {
    const held = new Set<number>();
    const pad = {
      id: 'test pad', mapping: 'standard', connected: true, axes: [0, 0, 0, 0],
      get buttons() {
        return Array.from({ length: 17 }, (_, i) => ({ pressed: held.has(i), value: held.has(i) ? 1 : 0 }));
      },
    };
    navigator.getGamepads = () => [pad as unknown as Gamepad];
    Object.assign(window, {
      press: async (button: number) => {
        const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        held.add(button);
        await frames();
        held.delete(button);
        await frames();
      },
    });
  });
  const errors = await open(page, 'English');
  await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
  const { PAD_BUTTONS } = await import('../../src/input/gamepad.ts');
  const press = (button: number) => page.evaluate((b) => (window as unknown as { press(b: number): Promise<void> }).press(b), button);
  await expect(primary(page)).toBeFocused();
  await press(PAD_BUTTONS.horn);
  await expect(page.locator('.quiz-pass')).toBeVisible();
  await expect(page.locator('.quiz-pass h2')).toContainText('controller');
  await press(PAD_BUTTONS.horn);
  await expect(options(page).first()).toBeFocused();
  await press(PAD_BUTTONS.reverse);
  await expect(options(page).nth(1)).toBeFocused();
  await press(PAD_BUTTONS.horn);
  await expect(options(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('a round says each thing once', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await open(page, 'English');
  await expect(page.locator('.screen-quiz .paper')).toHaveCount(0);
  await primary(page).click();
  const pass = page.locator('.quiz-pass');
  const name = (await pass.locator('.badge').textContent())!;
  expect((await pass.textContent())!.split(name)).toHaveLength(2);
  await expect(primary(page)).toHaveText('Ready');
  await primary(page).click();
  // The digits put the focus on a choice: its ring stays inside the scrolling body.
  await page.keyboard.press('1');
  const room = await page.locator('.quiz-option').first().evaluate((option) => {
    const body = option.closest('.screen-body')!.getBoundingClientRect();
    const box = option.getBoundingClientRect();
    return Math.min(box.left - body.left, body.right - box.right);
  });
  expect(room).toBeGreaterThanOrEqual(6);
  await expect(page.locator('.quiz-draft')).toHaveCount(0);
  await primary(page).click();
  await primary(page).click();
  await page.keyboard.press('1');
  await primary(page).click();
  await expect(page.locator('.quiz-why')).toBeVisible();
  await expect(page.locator('.screen-quiz')).not.toContainText('Now you');
  await page.keyboard.press('Escape');
  await expect(page.locator('.quiz-total')).toBeVisible();
  await expect(page.locator('.quiz-total .lamp-star, .quiz-total svg')).toHaveCount(0);
});

test('a test address shows the draft tag', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?screen=quiz&test=1');
  await page.getByRole('button', { name: 'English' }).click();
  await primary(page).click();
  await primary(page).click();
  await expect(page.locator('.quiz-draft')).toHaveText('Draft');
});

const longOpen = (page: Page) => page.locator('.quiz-long');

for (const size of SIZES) {
  for (const [lang, code] of [['English', 'en'], ['മലയാളം', 'ml']] as const) {
    test(`the long round, ${code} ${size.name}`, async ({ page }) => {
      test.setTimeout(400_000);
      await page.setViewportSize(size);
      const errors = await open(page, lang);
      const tag = `long-${code}-${size.name}`;
      await shot(page, `${tag}-entry`);
      await longOpen(page).click();
      await fits(page);
      await shot(page, `${tag}-intro`);
      await primary(page).click();
      await expect(options(page).first()).toBeFocused();
      await expect(page.locator('.long-bar')).toBeVisible();
      // The clock goes on without new buttons taking the focus away.
      await page.waitForTimeout(700);
      await expect(options(page).first()).toBeFocused();
      for (let at = 0; at < 30; at++) {
        await options(page).first().click();
        await expect(page.locator('.quiz-why, .quiz-option.answer')).toHaveCount(0);
        if (at === 0) {
          await fits(page);
          await shot(page, `${tag}-ask`);
        }
        if (at === 2) {
          // Left half way, the round is there again after a reload.
          await page.reload();
          await longOpen(page).click();
          await fits(page);
          await shot(page, `${tag}-goon`);
          await primary(page).click();
          await expect(page.locator('.quiz-top')).toContainText('30');
          await expect(options(page).first()).toHaveAttribute('aria-pressed', 'true');
        }
        await primary(page).click();
      }
      await expect(page.locator('.long-topics li')).toHaveCount(8);
      const wrong = await page.locator('.long-miss').count();
      expect(wrong).toBeGreaterThan(0);
      await fits(page);
      await shot(page, `${tag}-end`);
      // Where an answer comes from is shown only when asked for.
      await expect(page.locator('.long-source')).toHaveCount(0);
      await page.locator('input[name=long-sources]').check();
      await expect(page.locator('.long-source')).toHaveCount(wrong);
      await page.locator('.long-miss').first().evaluate((el) => el.scrollIntoView());
      await shot(page, `${tag}-wrong`);
      await primary(page).click();
      await expect(page.locator('.quiz-top')).toContainText(String(wrong));
      await options(page).first().click();
      await primary(page).click();
      await expect(page.locator('.quiz-why')).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
}

test('the long round runs out of time by itself, and can go without', async ({ page }) => {
  // Waits out one question in real time: a false clock would draw every frame of it.
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 640, height: 360 });
  const errors = await open(page, 'English');
  await longOpen(page).click();
  await primary(page).click();
  await expect(page.locator('.quiz-top')).toContainText('2 of 30', { timeout: 60_000 });
  await page.keyboard.press('Escape');
  await page.getByRole('switch').press('Space');
  await primary(page).press('Enter');
  await expect(page.locator('.quiz-top')).toContainText('2 of 30');
  await expect(page.locator('.long-bar, .long-time')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(longOpen(page)).toBeVisible();
  expect(errors).toEqual([]);
});

for (const size of SIZES) {
  test(`the long round with large text, ml ${size.name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, 'മലയാളം');
    await page.locator('.vd-ui').evaluate((ui) => (ui.dataset.text = 'large'));
    await longOpen(page).click();
    await primary(page).click();
    await options(page).first().click();
    await fits(page);
    await shot(page, `large-ask-${size.name}`);
    await page.keyboard.press('Escape');
    await fits(page);
    await shot(page, `large-goon-${size.name}`);
  });
}
