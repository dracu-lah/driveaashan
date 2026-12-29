import { readdirSync, readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { levelControls } from '../../src/app/controls.ts';
import { CLUTCH_DRILL, type ControlId } from '../../src/ui/hud/controls.ts';

// How much of a 640 x 360 phone the driving HUD takes, on the test page of `ui.spec.ts`.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/pages/ui.html`;
});

test.afterAll(() => server.close());
// A phone: with a mouse the HUD names keys instead.
test.use({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`${url}?${query}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await settle(page);
}

const settle = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.effect?.getTiming().iterations === Infinity || a.finished)));

/** The panels on screen, those that touch counted as one box, and the share of the screen under them. */
const boxes = (page: Page) =>
  page.evaluate(() => {
    const painted = [...document.querySelectorAll<HTMLElement>('.hud .control, .hud .pad, .hud-speed')].filter((element) => {
      const style = getComputedStyle(element);
      if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
      return style.backgroundColor !== 'rgba(0, 0, 0, 0)' || (style.borderTopWidth !== '0px' && style.borderTopColor !== 'rgba(0, 0, 0, 0)');
    });
    const rects = painted.map((element) => element.getBoundingClientRect());
    const group = rects.map((_, index) => index);
    const root = (index: number): number => (group[index] === index ? index : root(group[index]!));
    rects.forEach((a, i) =>
      rects.forEach((b, j) => {
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (i < j && x >= -0.5 && y >= -0.5 && (x > 1 || y > 1)) group[root(j)] = root(i);
      }),
    );
    const area = rects.reduce((sum, r) => sum + r.width * r.height, 0);
    return { count: new Set(rects.map((_, i) => root(i))).size, share: (100 * area) / (innerWidth * innerHeight) };
  });

const LEVELS = new URL('../../content/levels/', import.meta.url);
/** Every set of controls a car is given: each level's, with what appears later, and the drill's. */
const carSets = (gearbox: 'auto' | 'manual'): ControlId[][] => [
  ...readdirSync(LEVELS)
    .map((file) => JSON.parse(readFileSync(new URL(file, LEVELS), 'utf8')))
    .filter((level) => level.passes && level.defaults.vehicle === 'small')
    .map((level) => {
      const { now, later } = levelControls(level, gearbox);
      return [...now, ...later];
    }),
  ...(gearbox === 'manual' ? [[...CLUTCH_DRILL]] : []),
];

for (const gearbox of ['auto', 'manual'] as const) {
  for (const lang of ['en', 'ml']) {
    test(`car, ${gearbox}, ${lang}: at most 9 boxes under a quarter of the screen`, async ({ page }) => {
      await open(page, `${gearbox === 'manual' ? 'manual&' : ''}lang=${lang}`);
      let most = { share: 0, count: 0 };
      for (const controls of carSets(gearbox)) {
        await page.evaluate((shown) => window.drive({ hint: null, controls: shown, roadMirror: shown.includes('roadMirror') }), controls);
        await settle(page);
        const found = await boxes(page);
        if (found.share > most.share) await page.screenshot({ path: test.info().outputPath('most.png') });
        most = { share: Math.max(most.share, found.share), count: Math.max(most.count, found.count) };
      }
      console.log(`car ${gearbox} ${lang}: ${most.share.toFixed(1)}%, ${most.count} boxes`);
      expect(most.share).toBeLessThan(25);
      expect(most.count).toBeLessThanOrEqual(9);
    });
  }
}

/*
 * Each pedal, the horn, the clutch and the knob are used at once, so each is a box of its own.
 */
for (const ride of ['scooter', 'motorcycle&gears=manual', 'auto&gears=manual', 'bus&gears=manual', 'lorry&gears=manual']) {
  for (const lang of ['en', 'ml']) {
    test(`${ride}, ${lang}: every control takes under a quarter of the screen`, async ({ page }) => {
      await open(page, `ride=${ride}&lang=${lang}`);
      await page.evaluate(() => window.drive({ hint: null, roadMirror: true }));
      await settle(page);
      const found = await boxes(page);
      console.log(`${ride} ${lang}: ${found.share.toFixed(1)}%, ${found.count} boxes`);
      expect(found.count).toBeLessThanOrEqual(9);
      await page.screenshot({ path: test.info().outputPath('hud.png') });
      expect(found.share).toBeLessThan(25);
    });
  }
}

const TEXT = new URL('../../content/text/en/', import.meta.url);
/** Every line the driving hint can say. */
const HINTS = readdirSync(TEXT).flatMap((file) =>
  Object.entries(JSON.parse(readFileSync(new URL(file, TEXT), 'utf8')) as Record<string, { kind?: string }>)
    .filter(([, line]) => line.kind === 'hint')
    .map(([key]) => key),
);
const SIZES = [{ width: 640, height: 360 }, { width: 360, height: 640 }, { width: 844, height: 390 }];
const RIDDEN = ['', 'manual', 'ride=motorcycle&gears=manual', 'ride=auto&gears=manual', 'ride=bus&gears=manual', 'ride=lorry&gears=manual'];

/** Pairs of buttons that lie on each other; touching is how a stack is drawn. */
const lying = (page: Page) =>
  page.evaluate(() => {
    const shown = [...document.querySelectorAll<HTMLElement>('.hud .control:not(.control-steer), .hud-speed')].filter((element) =>
      element.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
    );
    return shown.flatMap((a, i) =>
      shown.slice(i + 1).flatMap((b) => {
        const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
        const wide = Math.min(p.right, q.right) - Math.max(p.left, q.left);
        const tall = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        return wide > 1 && tall > 1 ? [`${a.className} on ${b.className}`] : [];
      }),
    );
  });

for (const size of SIZES) {
  for (const lang of ['en', 'ml']) {
    test(`${size.width} x ${size.height}, ${lang}: buttons apart, every hint above the road, words readable`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const query of RIDDEN) {
        await open(page, `${query}&lang=${lang}`);
        await page.evaluate(() => window.drive({ hint: null, roadMirror: true, kmh: 0 }));
        await settle(page);
        expect(await lying(page), query).toEqual([]);
        const bad = await page.evaluate((keys) => {
          const under: string[] = [];
          for (const key of keys) {
            window.drive({ hint: { key: key as never } });
            const hint = document.querySelector('.hud-hint')!.getBoundingClientRect();
            const hit = [...document.querySelectorAll<HTMLElement>('.hud .control:not(.control-steer)')].some((button) => {
              if (!button.checkVisibility({ visibilityProperty: true })) return false;
              const b = button.getBoundingClientRect();
              return b.left < hint.right - 1 && b.right > hint.left + 1 && b.top < hint.bottom - 1 && b.bottom > hint.top + 1;
            });
            if (hit || hint.left < 0 || hint.right > innerWidth || hint.bottom > innerHeight * 0.45) under.push(key);
          }
          return under;
        }, HINTS);
        expect(bad, query).toEqual([]);
        const small = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('.hud .control *, .hud .air-gauge *')]
            .filter((element) => element.checkVisibility({ visibilityProperty: true }) && [...element.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
            .filter((element) => parseFloat(getComputedStyle(element).fontSize) < 16 || element.scrollWidth > element.clientWidth + 1 && element.clientWidth > 0)
            .map((element) => `${element.textContent} ${getComputedStyle(element).fontSize}`),
        );
        expect(small, query).toEqual([]);
      }
    });
  }
}

/** Words that reach past the sides of their own control. */
const spilling = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.hud .control')]
      .filter((control) => control.checkVisibility({ visibilityProperty: true }))
      .flatMap((control) => {
        const box = control.getBoundingClientRect();
        const walker = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
        const found: string[] = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent!.trim() || !node.parentElement!.checkVisibility({ visibilityProperty: true })) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const out = [...range.getClientRects()].some((r) => r.left < box.left - 0.5 || r.right > box.right + 0.5);
          if (out) found.push(`${node.textContent} out of ${control.className}`);
        }
        return found;
      }),
  );

for (const size of SIZES) {
  for (const lang of ['en', 'ml']) {
    test(`${size.width} x ${size.height}, ${lang}: every word stays inside its control`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const query of RIDDEN) {
        await open(page, `${query}&lang=${lang}`);
        for (const moving of [0, 20]) {
          await page.evaluate((kmh) => window.drive({ hint: null, roadMirror: true, kmh }), moving);
          await settle(page);
          expect(await spilling(page), `${query} at ${moving}`).toEqual([]);
        }
      }
    });
  }
}

test('an open door is shut by the first press', async ({ page }) => {
  await open(page, 'ride=bus');
  await page.evaluate(() => window.drive({ kmh: 0, heavy: { airFull: 8, airWarn: 5, hot: false, door: 'open', holdSpeed: false, gear: 0 } }));
  await page.locator('.control-door').click();
  expect(await page.evaluate(() => window.input.read(0).door)).toBe('closed');
});

test('a pedal keeps its word', async ({ page }) => {
  await open(page, '');
  const brake = page.locator('.control-brake');
  for (let use = 0; use < 4; use++) await brake.click();
  await expect(brake.locator('.word')).toBeVisible();
});

/** The middle of the screen under the horizon, where the road ahead is drawn. */
const onRoad = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.mirror-frame[data-open]')]
      .filter((frame) => {
        const r = frame.getBoundingClientRect();
        return r.right > innerWidth * 0.35 && r.left < innerWidth * 0.65 && r.bottom > innerHeight * 0.2 && r.top < innerHeight * 0.7;
      })
      .map((frame) => frame.className),
  );

for (const size of [{ width: 640, height: 360 }, { width: 844, height: 390 }, { width: 1280, height: 720 }]) {
  for (const hand of ['right', 'left']) {
    test(`no open mirror covers the road ahead at ${size.width}, ${hand}-handed`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const query of ['', 'big', 'ride=lorry']) {
        await open(page, `${query}&hand=${hand}`);
        for (const mirror of ['leftMirror', 'rightMirror', 'insideMirror', 'roadMirror'] as const) {
          await page.evaluate((id) => {
            window.ui.hud.reset();
            window.ui.hud.look(id);
            window.drive({ roadMirror: true });
          }, mirror);
          await settle(page);
          if (!(query === 'ride=lorry' && mirror === 'insideMirror')) await expect(page.locator(`.frame-${mirror}`)).toHaveAttribute('data-open');
          expect(await onRoad(page), `${query} ${mirror}`).toEqual([]);
        }
        await page.screenshot({ path: test.info().outputPath(`mirror-${query || 'car'}.png`) });
      }
    });
  }
}

const open2 = (page: Page) => page.locator('.mirror-frame[data-open]');

test('below 800 px one mirror is open at a time, and both side mirrors in reverse', async ({ page }) => {
  await open(page, '');
  await page.evaluate(() => {
    window.ui.hud.look('leftMirror');
    window.ui.hud.look('rightMirror');
    window.drive({});
  });
  await expect(open2(page)).toHaveCount(1);
  await expect(page.locator('.frame-rightMirror')).toHaveAttribute('data-open');
  await page.evaluate(() => window.drive({ selector: 'R', time: 10 }));
  await expect(open2(page)).toHaveCount(2);
  await expect(page.locator('.frame-leftMirror')).toHaveAttribute('data-open');
  await expect(page.locator('.frame-rightMirror')).toHaveAttribute('data-open');
});

test('a word leaves its control after three uses', async ({ page }) => {
  await open(page, '');
  const mirror = page.locator('.control-leftMirror');
  const slide = page.locator('.control-steer .word');
  for (let use = 0; use < 3; use++) {
    await expect(mirror.locator('.word')).toBeVisible();
    await expect(slide).toBeVisible();
    await mirror.click();
    await page.locator('.control-rightMirror').click();
    await page.locator('.control-steer').click();
  }
  await expect(mirror.locator('.word')).toBeHidden();
  await expect(slide).toBeHidden();
  await expect(mirror).toHaveAccessibleName(/mirror/i);
  await expect(page.locator('.control-lookLeft .word')).toBeVisible();
});

test('indicator buttons are hidden where nothing needs them', async ({ page }) => {
  await open(page, '');
  await page.evaluate(() => window.drive({ signals: false }));
  await expect(page.locator('.control-signalLeft')).toBeHidden();
  await expect(page.locator('.control-signalRight')).toBeHidden();
  await expect(page.locator('.control-lookLeft')).toBeVisible();
});

test('a driving hint carries the Law mark and never Advice', async ({ page }) => {
  await open(page, '');
  await page.evaluate(() => window.drive({ hint: { key: 'road.look_behind' } }));
  await expect(page.locator('.hud-hint')).toContainText('Look behind');
  await expect(page.locator('.hud .tag')).toBeEmpty();
});

test('one sound picture for each vehicle, with its newest place', async ({ page }) => {
  await open(page, '');
  const chips = page.locator('.sound-pictures li');
  await page.evaluate(() => window.ui.hud.chips.show(['chip.horn.scooter.behind', 'chip.engine.scooter.behind'], 1));
  await expect(chips).toHaveText(['Scooter horn, behind']);
  await page.evaluate(() => window.ui.hud.chips.show(['chip.engine.scooter.right', 'chip.engine.bus.ahead'], 2));
  await expect(chips).toHaveText(['Scooter, right', 'Bus, ahead']);
});

test('the clutch is empty at rest and fills with the pressure', async ({ page }) => {
  await open(page, 'manual');
  const filled = () => page.locator('.control-clutch .fill').evaluate((fill) => Math.round(fill.getBoundingClientRect().height));
  await page.evaluate(() => window.drive({ clutch: 0, time: 1 }));
  expect(await filled()).toBe(0);
  await page.evaluate(() => window.drive({ clutch: 1, time: 2 }));
  expect(await filled()).toBeGreaterThan(60);
  await expect(page.locator('.control-clutch small')).toHaveCSS('font-size', '16px');
});

/* The most a car is ever given: a gear car at night, with a road mirror, a sound heard on each side and a line up. */
const FULL = 'manual&night';

/** What the fullest screen gets wrong: small targets and words, and anything on the car, the road ahead or another. */
const wrong = (page: Page) =>
  page.evaluate(() => {
    const shown = (selector: string) =>
      [...document.querySelectorAll<HTMLElement>(selector)].filter((element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    const box = (element: Element) => ({ name: element.getAttribute('aria-label') || element.textContent || element.className, r: element.getBoundingClientRect() });
    const buttons = shown('.hud .control:not(.control-steer)').map(box);
    const rest = [...buttons, ...shown('.hud-speed, .sound-pictures li').map(box)];
    const hint = shown('.hud-hint:not([data-empty])').map(box);
    const all = [...rest, ...hint];
    const found: string[] = [];
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        const wide = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const tall = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (wide > 1 && tall > 1) found.push(`${a.name} on ${b.name}`);
      }
    });
    // Where the car and the road ahead of it are drawn.
    const upright = innerHeight > innerWidth;
    const [left, right, top, bottom] = upright ? [0.38, 0.62, 0.36, 0.62] : [0.42, 0.58, 0.36, 0.66];
    // The line stands above the road far ahead, as its own test has it.
    for (const { name, r } of hint) if (r.bottom > innerHeight * 0.45) found.push(`${name} down to ${r.bottom.toFixed(0)}`);
    for (const { name, r } of rest) {
      const at = `${r.left.toFixed(0)},${r.top.toFixed(0)} ${r.right.toFixed(0)},${r.bottom.toFixed(0)}`;
      if (r.right > innerWidth * left + 1 && r.left < innerWidth * right - 1 && r.bottom > innerHeight * top + 1 && r.top < innerHeight * bottom - 1) found.push(`${name} on the road ${at}`);
      if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) found.push(`${name} off the screen`);
    }
    // The wheel is round: nothing may reach into its circle, and the back gesture keeps its strip.
    const [wheel] = shown(".hud[data-steering='wheel'] .control-steer").map(box);
    if (!wheel) found.push('no wheel');
    else {
      const { left: wl, right: wr, top: wt, width } = wheel.r;
      const [x, y, radius] = [wl + width / 2, wt + width / 2, width / 2];
      if (width < 120) found.push(`wheel ${width.toFixed(0)} across`);
      if (wl < 24 - 0.5 || wr > innerWidth - 24 + 0.5 || wheel.r.bottom > innerHeight) found.push(`wheel in the edge strip ${wl.toFixed(0)} ${wr.toFixed(0)}`);
      if (wr > innerWidth * left && wl < innerWidth * right && wheel.r.bottom > innerHeight * top && wt < innerHeight * bottom) found.push(`wheel on the road ${wt.toFixed(0)}`);
      for (const { name, r } of rest) {
        const near = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
        if (near < radius - 0.5) found.push(`${name} on the wheel by ${(radius - near).toFixed(0)}`);
      }
    }
    for (const { name, r } of buttons) if (r.width < 44 || r.height < 44) found.push(`${name} is ${r.width.toFixed(0)} x ${r.height.toFixed(0)}`);
    for (const element of shown('.hud .control *, .hud .sound-pictures li, .hud-hint *, .hud-speed *')) {
      if (![...element.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim())) continue;
      if (parseFloat(getComputedStyle(element).fontSize) < 16 || (element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1)) found.push(`word ${element.textContent} ${element.scrollWidth}/${element.clientWidth} ${getComputedStyle(element).fontSize}`);
    }
    return found;
  });

for (const size of SIZES) {
  for (const lang of ['en', 'ml']) {
    for (const hand of ['right', 'left']) {
      test(`fullest set, ${size.width} x ${size.height}, ${lang}, ${hand}-handed: everything in its own place`, async ({ page }) => {
        await page.setViewportSize(size);
        for (const extra of ['', '&larger', '&larger&text=large', '&text=large']) {
          await open(page, `${FULL}&lang=${lang}&hand=${hand}${extra}`);
          await page.evaluate(() => {
            window.drive({ roadMirror: true, kmh: 0, hint: { key: 'bend.slow_on_straight' }, time: 1 });
            window.ui.hud.chips.show(['chip.horn.scooter.left', 'chip.engine.bus.behind'], 1);
          });
          await settle(page);
          await page.screenshot({ path: test.info().outputPath(`full${extra.replaceAll('&', '-')}.png`) });
          expect(await wrong(page), extra).toEqual([]);
        }
      });
    }
  }
}

test('the larger step is larger upright too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const pedal = () => page.locator('.control-brake').evaluate((element) => element.getBoundingClientRect().height);
  await open(page, '');
  const plain = await pedal();
  await open(page, 'larger');
  expect(await pedal()).toBeGreaterThan(plain);
});

for (const size of SIZES) {
  test(`Carry on stays where it is, under no mirror, ${size.width} x ${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, 'manual');
    const places: string[] = [];
    for (const hint of [null, { key: 'bend.slow_on_straight' as const }]) {
      await page.evaluate((line) => window.drive({ offer: 'carryOn', hint: line }), hint);
      for (const mirror of ['leftMirror', 'rightMirror', 'insideMirror'] as const) {
        await page.evaluate((id) => {
          window.ui.hud.look(id);
          window.drive({});
        }, mirror);
        await settle(page);
        const found = await page.evaluate(() => {
          const offer = document.querySelector('.hud-offer')!.getBoundingClientRect();
          const under = [...document.querySelectorAll('.mirror-frame[data-open], .hud-hint:not([data-empty])')].filter((element) => {
            const r = element.getBoundingClientRect();
            return r.left < offer.right - 1 && r.right > offer.left + 1 && r.top < offer.bottom - 1 && r.bottom > offer.top + 1;
          });
          return { at: `${offer.left.toFixed(0)},${offer.top.toFixed(0)}`, under: under.map((element) => element.className) };
        });
        expect(found.under, mirror).toEqual([]);
        places.push(found.at);
      }
    }
    expect(new Set(places).size).toBe(1);
  });
}

test('one side keeps its word until the other has been used too', async ({ page }) => {
  await open(page, '');
  const [left, right] = [page.locator('.control-leftMirror'), page.locator('.control-rightMirror')];
  for (let use = 0; use < 3; use++) await left.click();
  await expect(left.locator('.word')).toBeVisible();
  for (let use = 0; use < 3; use++) await right.click();
  await expect(left.locator('.word')).toBeHidden();
  await expect(right.locator('.word')).toBeHidden();
  for (let use = 0; use < 4; use++) await page.locator('.control-horn').click();
  await expect(page.locator('.control-horn .word')).toBeVisible();
});

test('the reverse lever beside a knob is named, and lit only in reverse', async ({ page }) => {
  await open(page, 'ride=auto&gears=manual');
  const lever = page.locator('.control-gear');
  await page.evaluate(() => window.drive({ selector: 'D', gear: 1 }));
  await expect(lever).toHaveText('Reverse');
  await expect(lever).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(() => window.drive({ selector: 'R', gear: -1 }));
  await expect(lever).toHaveAttribute('aria-pressed', 'true');
});

test('the bite gauge stands clear of the line upright', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, 'manual&lang=ml');
  await page.evaluate(() => {
    const panel = document.createElement('section');
    panel.className = 'drill-panel';
    panel.innerHTML = '<p>12 cm</p><p>1 / 3</p><div style="height:44px"></div>';
    document.querySelector('.vd-ui')!.append(panel);
    window.drive({ hint: { key: 'bend.slow_on_straight' } });
  });
  await page.addStyleTag({ url: '/src/ui/drill/panel.css' });
  await settle(page);
  const [hint, panel] = await Promise.all(['.hud-hint', '.drill-panel'].map((selector) => page.locator(selector).boundingBox()));
  expect(panel!.y).toBeGreaterThan(hint!.y + hint!.height);
});

/** A parking level's controls: the handbrake and the gear lever side by side. */
const PARKING = (() => {
  const { now, later } = levelControls(JSON.parse(readFileSync(new URL('park.1.json', LEVELS), 'utf8')), 'auto');
  return [...now, ...later];
})();

for (const size of [{ width: 640, height: 360 }, { width: 360, height: 640 }]) {
  for (const lang of ['en', 'ml']) {
    test(`${size.width} x ${size.height}, ${lang}: parking buttons, the helper and a heard sound each have their room`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const query of ['', 'manual', 'hand=left']) {
        await open(page, `${query}&lang=${lang}`);
        await page.evaluate((shown) => window.drive({ hint: null, controls: shown, selector: 'R', kmh: 5 }), PARKING);
        await settle(page);
        expect(await spilling(page), query).toEqual([]);
        await page.evaluate(async (lang) => {
          const paths = ['/src/ui/parking/index.tsx', '/src/app/i18n.ts'];
          const [parking, i18n] = await Promise.all(paths.map((path) => import(/* @vite-ignore */ path)));
          parking.showParking(document.querySelector('.vd-ui'), i18n.createI18n(lang), () => {}).helper('come');
          window.ui.hud.chips.show(['chip.engine.lorry.behind'], 1);
          window.drive({ hint: { key: 'bend.slow_on_straight' }, time: 10 });
        }, lang);
        await expect(page.locator('.mirror-frame[data-open]')).toHaveCount(2);
        await settle(page);
        const lies = await page.evaluate(() => {
          const rects = (selector: string) =>
            [...document.querySelectorAll(selector)].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => e.getBoundingClientRect());
          const others = '.hud-speed, .hud .pad, .hud-hint, .mirror-frame[data-open], .hud-clutch';
          return ['.yard-helper', '.sound-pictures li'].flatMap((selector) =>
            rects(selector).flatMap((a) =>
              rects(others)
                .filter((b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1)
                .map((b) => `${selector} at ${Math.round(a.left)},${Math.round(a.top)} on ${Math.round(b.left)},${Math.round(b.top)}`),
            ),
          );
        });
        await page.screenshot({ path: test.info().outputPath(`parking-${query || 'car'}.png`) });
        expect(lies, query).toEqual([]);
      }
    });
  }
}
