import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

// The test page is not part of the built game, so it has its own dev server.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/ui.html`;
});

test.afterAll(() => server.close());

const SIZES = [
  { name: '640x360', width: 640, height: 360 },
  { name: '844x390', width: 844, height: 390 },
  { name: '360x640', width: 360, height: 640 },
];
const LANGUAGES = ['en', 'ml'];

async function open(page: Page, query: string): Promise<void> {
  const errors: string[] = [];
  page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${url}?${query}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.effect?.getTiming().iterations === Infinity || a.finished)));
  expect(errors).toEqual([]);
}

const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });

/** Pairs of HUD parts that cover each other, and parts that leave the screen. */
const clashes = (page: Page) =>
  page.evaluate(() => {
    const parts = [
      ...document.querySelectorAll<HTMLElement>(
        '.hud .control:not(.control-steer), .hud .pad, .hud-hint, .hud-speed, .mirror-frame[data-open], .sound-pictures li, .hud-offer',
      ),
    ].filter((element) => element.checkVisibility({ visibilityProperty: true }));
    const name = (element: HTMLElement) => element.dataset.chip ?? element.className;
    const found: string[] = [];
    parts.forEach((a, index) => {
      const one = a.getBoundingClientRect();
      if (one.left < -0.5 || one.top < -0.5 || one.right > innerWidth + 0.5 || one.bottom > innerHeight + 0.5) {
        found.push(`${name(a)} leaves the screen`);
      }
      for (const b of parts.slice(index + 1)) {
        // The inside and roadside mirrors open over their own buttons.
        const pair = `${a.className} ${b.className}`;
        if (/frame-(inside|road)Mirror/.test(pair) && /control-(inside|road)Mirror/.test(pair)) continue;
        const two = b.getBoundingClientRect();
        const x = Math.min(one.right, two.right) - Math.max(one.left, two.left);
        const y = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top);
        if (x > 0.5 && y > 0.5) found.push(`${name(a)} / ${name(b)}`);
      }
    });
    return found;
  });

/**
 * Parts inside x 12 to 180 from y 128, kept for the gear coach at 640 x 360: down to y 232 above
 * the slide area, and to the top of the wheel. It gives way to an open mirror.
 */
const inCoachRoom = (page: Page) =>
  page.evaluate(() => {
    const bottom = document.querySelector(".hud[data-steering='wheel']") ? 220 : 232;
    return [...document.querySelectorAll<HTMLElement>('.hud .control:not(.control-steer), .hud .pad, .hud-hint')]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        const shown = element.checkVisibility({ visibilityProperty: true });
        return shown && box.left < 180 && box.right > 12 && box.top < bottom && box.bottom > 128;
      })
      .map((element) => element.className);
  });

const settle = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.effect?.getTiming().iterations === Infinity || a.finished)));

for (const size of SIZES) {
  for (const lang of LANGUAGES) {
    test(`HUD fits at ${size.name} in ${lang}, also with long text and open mirrors`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const long of ['', '&long=1']) {
        await open(page, `lang=${lang}${long}`);
        await page.evaluate(() => {
          window.ui.hud.chips.show(['chip.horn.car.behind', 'chip.gravel.left'], 0);
          window.drive({ glow: 'brake' });
        });
        await settle(page);
        if (!long) await shot(page, `hud-${size.name}-${lang}`);
        expect(await clashes(page)).toEqual([]);
        if (size.width === 640) expect(await inCoachRoom(page)).toEqual([]);

        const mirrors = [['leftMirror'], ['rightMirror'], ['insideMirror'], ['leftMirror', 'rightMirror']] as const;
        for (const open of mirrors) {
          await page.evaluate((list) => {
            window.ui.hud.reset();
            for (const mirror of list) window.ui.hud.look(mirror);
            window.drive({ time: 0 });
          }, open);
          await settle(page);
          if (!long && open.length === 1) await shot(page, `hud-${size.name}-${lang}-${open[0]}`);
          expect(await clashes(page), open.join()).toEqual([]);
          if (size.width === 640) expect(await inCoachRoom(page), open.join()).toEqual([]);
          await expect(page.locator('.control-lookLeft')).toBeVisible();
          await expect(page.locator('.control-lookRight')).toBeVisible();
          await expect(page.locator('.hud-speed')).toBeVisible();
        }
        const lines = await page.locator('.hint-text').evaluate((element) => {
          const style = getComputedStyle(element.parentElement!);
          return element.parentElement!.clientHeight / parseFloat(style.lineHeight);
        });
        // Malayalam and padded text are planning guesses; three lines is the budget's limit.
        expect(lines).toBeLessThan(long ? 4.5 : 3.5);
      }
    });

    for (const screen of ['pause', 'rewind', 'replay', 'results', 'settings']) {
      test(`${screen} fits at ${size.name} in ${lang}`, async ({ page }) => {
        await page.setViewportSize(size);
        for (const long of ['', '&long=1']) {
          await open(page, `screen=${screen}&lang=${lang}${long}&count=4&contact=1`);
          const retry = page.locator('.screen .btn.primary');
          await expect(retry).toHaveCount(1);
          await expect(retry).toBeEnabled();
          await settle(page);
          if (!long) await shot(page, `${screen}-${size.name}-${lang}`);
          const spill = await page.locator('.screen').evaluate((dialog) => {
            const body = dialog.querySelector('.screen-body')!;
            const out = [...dialog.querySelectorAll('.screen-actions button')].filter((b) => {
              const box = b.getBoundingClientRect();
              return box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight;
            });
            return { sideways: body.scrollWidth - body.clientWidth, buttonsOut: out.length, room: body.clientHeight };
          });
          expect(spill.sideways).toBeLessThanOrEqual(0);
          expect(spill.buttonsOut).toBe(0);
          // The replay strip is low on purpose.
          expect(spill.room).toBeGreaterThan(screen === 'replay' ? 48 : 90);
        }
      });
    }
  }
}

test('other layouts keep clear', async ({ page }) => {
  for (const [width, height, query] of [
    [844, 390, 'hand=left'],
    [640, 360, 'hand=left'],
    [844, 390, 'larger=1'],
    [640, 360, 'larger=1'],
    [844, 390, 'big=1'],
    [640, 360, 'big=1&lang=ml'],
    [700, 320, 'lang=en'],
  ] as const) {
    await page.setViewportSize({ width, height });
    await open(page, query);
    await page.evaluate(() => {
      window.ui.hud.chips.show(['chip.horn.car.behind'], 0);
      window.ui.hud.look('leftMirror');
      window.drive({ offer: 'carryOn' });
    });
    await settle(page);
    await shot(page, `layout-${width}x${height}-${query.replace(/\W/g, '')}`);
    expect(await clashes(page), `${width}x${height} ${query}`).toEqual([]);
  }
});

// Reversing is the fullest the screen gets: both mirrors, a spoken line and "Carry on".
test('manual and two-wheeler layouts keep clear while reversing and waiting', async ({ page }) => {
  for (const size of SIZES) {
    for (const lang of LANGUAGES) {
      for (const layout of ['', 'manual=1', 'manual=1&hand=left', 'ride=1']) {
        await page.setViewportSize(size);
        await open(page, `${layout}&lang=${lang}`);
        // "Carry on" waits for a stop, and the side mirrors stay open only until then.
        for (const state of [{ selector: 'R' as const, gear: -1 }, { selector: 'D' as const, gear: 1, offer: 'carryOn' as const }]) {
          await page.evaluate((patch) => window.drive(patch), state);
          await settle(page);
          const name = `${size.name} ${lang} ${layout} ${state.selector}`;
          await shot(page, `full-${name.replace(/\W/g, '-')}`);
          expect(await clashes(page), name).toEqual([]);
        }
      }
    }
  }
});

test('mirrors close after 2 s, on a second tap, or when a hold ends', async ({ page }) => {
  await page.setViewportSize(SIZES[1]!);
  await open(page, '');
  const frame = page.locator('.frame-leftMirror');
  const at = (time: number) =>
    page.evaluate((now) => {
      window.ui.hud.look(window.input.read(1 / 60).look);
      window.drive({ time: now });
    }, time);
  const button = page.locator('.control-leftMirror');

  await button.click();
  await at(0);
  await expect(frame).toHaveAttribute('data-open');
  await at(1.9);
  await expect(frame).toHaveAttribute('data-open');
  await at(2.1);
  await expect(frame).not.toHaveAttribute('data-open');

  await button.click();
  await at(3);
  await button.click();
  await at(3.1);
  await expect(frame).not.toHaveAttribute('data-open');

  await button.hover();
  await page.mouse.down();
  await at(4);
  await at(9);
  await expect(frame).toHaveAttribute('data-open');
  await page.mouse.up();
  await at(9.1);
  await expect(frame).not.toHaveAttribute('data-open');

  await page.evaluate(() => window.drive({ selector: 'R', time: 10 }));
  await expect(frame).toHaveAttribute('data-open');
  await expect(page.locator('.frame-rightMirror')).toHaveAttribute('data-open');
});

test('gear and signal buttons send what they show', async ({ page }) => {
  await open(page, '');
  const read = () => page.evaluate(() => ({ ...window.input.read(1 / 60) }));
  const gear = page.locator('.control-gear');
  await expect(gear).toContainText('1');
  await gear.click();
  expect((await read()).gear).toBe('R');
  await page.evaluate(() => window.drive({ selector: 'R', gear: -1 }));
  await expect(gear).toContainText('R');
  await page.locator('.control-gear').click();
  expect((await read()).gear).toBe('D');
  await page.locator('.control-signalLeft').click();
  expect((await read()).indicator).toBe('left');
  await page.evaluate(() => window.drive({ indicator: 'left' }));
  await page.locator('.control-signalLeft').click();
  expect((await read()).indicator).toBe('off');
});

test('menus work from the keyboard', async ({ page }) => {
  await open(page, 'screen=pause');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('.screen-settings')).toBeVisible();
  // Arrows move inside a group and the change applies at once, with focus kept.
  await page.getByRole('radio', { name: 'English' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.vd-ui')).toHaveAttribute('lang', 'ml');
  await expect(page.getByRole('radio', { name: 'മലയാളം' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.screen-pause')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.screen')).toHaveCount(0);
  const events = await page.evaluate(() => window.events.map((event) => event.type));
  expect(events).toEqual(['settings', 'settingsClosed', 'resume']);
});

test('"Try again" waits in a kept place, and Erase needs a second button', async ({ page }) => {
  await open(page, 'screen=rewind');
  const retry = page.locator('.screen-rewind .retry');
  await expect(retry).toBeHidden();
  const before = await page.getByRole('button', { name: 'See it again' }).boundingBox();
  await expect(retry).toBeVisible();
  expect(await page.getByRole('button', { name: 'See it again' }).boundingBox()).toEqual(before);

  await open(page, 'screen=settings');
  await page.getByRole('button', { name: 'Erase progress' }).click();
  expect(await page.evaluate(() => window.events)).toEqual([]);
  await page.getByRole('button', { name: 'Yes, erase my progress' }).click();
  expect(await page.evaluate(() => window.events)).toEqual([{ type: 'erase' }]);
});

for (const size of SIZES) {
  for (const lang of LANGUAGES) {
    test(`title fits at ${size.name} in ${lang}`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const query of ['', '&offers=1']) {
        await open(page, `screen=title&lang=${lang}${query}`);
        await settle(page);
        if (!query) await shot(page, `title-${size.name}-${lang}`);
        const out = await page.locator('.title-screen').evaluate((dialog) => {
          const foot = dialog.querySelector('.screen-start')!.getBoundingClientRect().top;
          const logo = dialog.querySelector('.logo')!.getBoundingClientRect();
          return [...dialog.querySelectorAll('button')]
            .filter((button) => {
              const box = button.getBoundingClientRect();
              const overLogo = box.left < logo.right - 1 && box.top < logo.bottom - 1 && box.right > logo.left + 1;
              return box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > foot || overLogo;
            })
            .map((button) => button.textContent);
        });
        expect(out, query).toEqual([]);
      }
    });
  }
}

for (const lang of LANGUAGES) {
  test(`the mistake card leaves the reveal its room and breaks no word, ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    await open(page, `screen=rewind&card=1&lang=${lang}`);
    const card = (await page.locator('.screen-rewind').boundingBox())!;
    expect(card.height).toBeLessThanOrEqual(360 * 0.55);
    for (const label of await page.locator('.screen-rewind .bar:visible span').all()) {
      expect(await label.evaluate((element) => element.getClientRects().length === 1 && element.scrollWidth <= element.parentElement!.clientWidth)).toBe(true);
    }
    await expect(page.locator('.screen-rewind .bar:visible')).toHaveCount(2);
    await expect(page.locator('.screen-rewind .card-line .first')).toBeHidden();
  });
}

/** Buttons under 48 px, overlapping or off the screen, cut words, and words below the fold. */
const cramped = (page: Page) =>
  page.locator('.screen-rewind').evaluate((dialog) => {
    const found: string[] = [];
    const buttons = [...dialog.querySelectorAll('button')].filter((b) => b.checkVisibility({ visibilityProperty: true }));
    buttons.forEach((a, index) => {
      const one = a.getBoundingClientRect();
      if (one.height < 47.9) found.push(`${a.textContent}: ${one.height} px`);
      if (one.left < 0 || one.right > innerWidth || one.top < 0 || one.bottom > innerHeight) found.push(`${a.textContent} is off the screen`);
      if (a.scrollWidth > a.clientWidth || a.scrollHeight > a.clientHeight) found.push(`${a.textContent} is cut`);
      for (const b of buttons.slice(index + 1)) {
        const two = b.getBoundingClientRect();
        if (Math.min(one.right, two.right) - Math.max(one.left, two.left) > 0.5 && Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > 0.5) {
          found.push(`${a.textContent} / ${b.textContent}`);
        }
      }
    });
    const body = dialog.querySelector('.screen-body')!;
    if (body.scrollWidth > body.clientWidth) found.push('the body spills sideways');
    if (body.scrollHeight > body.clientHeight + 1) found.push(`${body.scrollHeight - body.clientHeight} px of the body are below the fold`);
    return found;
  });

for (const size of [SIZES[0]!, SIZES[2]!]) {
  for (const lang of LANGUAGES) {
    test(`the mistake card is uncrowded and uncut at ${size.name} in ${lang}`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const count of [1, 2, 3, 4, 5]) {
        await open(page, `screen=rewind&lang=${lang}&count=${count}&contact=1&card=1`);
        await expect(page.locator('.screen-rewind .retry')).toBeEnabled();
        await settle(page);
        await shot(page, `card-${count}-${size.name}-${lang}`);
        await expect(page.locator('.screen-rewind .offer .btn')).toHaveCount(count === 1 ? 0 : 1);
        expect(await cramped(page), `count ${count}`).toEqual([]);
        // "More" is there only when something is behind it.
        if (!(await page.locator('.screen-rewind .more').count())) continue;
        await page.locator('.screen-rewind .more').click();
        await settle(page);
        await shot(page, `card-${count}-more-${size.name}-${lang}`);
        expect(await cramped(page), `count ${count}, more`).toEqual([]);
      }
    });
  }
}

test('the stop card is as high as its words, and "Skip" is quiet', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await open(page, 'screen=stop');
  expect((await page.locator('.screen-stop').boundingBox())!.height).toBeLessThanOrEqual(110);
  await expect(page.locator('.screen-stop .btn').first()).not.toHaveClass(/primary/);
});

test('a change in settings leaves the same screen open, where it was', async ({ page }) => {
  await open(page, 'screen=settings');
  const screen = page.locator('.screen-settings');
  await screen.evaluate((element) => (element.dataset.same = 'yes'));
  const same = () => expect(page.locator('.screen-settings[data-same]')).toBeVisible();
  const place = () => page.locator('.screen-body').evaluate((body) => Math.round(body.scrollTop));

  for (const row of await screen.locator('input[type="checkbox"]').all()) {
    await row.scrollIntoViewIfNeeded();
    const [before, at] = [await row.isChecked(), await place()];
    await row.click();
    await expect(row).toBeChecked({ checked: !before });
    // A larger text or control may push the list, and nothing else.
    if ((await row.getAttribute('name')) !== 'biggerAndSlower') expect(Math.abs((await place()) - at)).toBeLessThan(3);
    await same();
  }
  for (const [name, value] of [['reducedMotion', 'off'], ['gearbox', 'manual'], ['pathHelp', 'off'], ['gearCoach', 'always'], ['scolding', 'full'], ['picture', 'light'], ['textSize', 'large']] as const) {
    const pick = page.locator(`input[name="${name}"][value="${value}"]`);
    await screen.locator('label', { has: pick }).click();
    await expect(pick).toBeChecked();
    await expect(pick).toBeFocused();
    await same();
  }
  await screen.locator('label', { has: page.locator('input[name="lang"][value="ml"]') }).click();
  await expect(screen.locator('h2').first()).toHaveText('ഭാഷ');
  await expect(screen.locator('input[name="pathHelp"][value="off"]')).toBeChecked();
  await same();
});
