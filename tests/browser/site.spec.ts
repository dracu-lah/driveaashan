/** The built website in dist-site/ (the web server command runs the build). */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { preview, type PreviewServer } from 'vite';
import { LANGS } from '../../src/app/i18n.ts';
import { PAGE_IDS, PAGES } from '../../site/pages.ts';
import { siteLines } from '../../tools/site/text.ts';
import { CLARITY, counting, fakeServices, recording, REPORT } from './counting.ts';

let server: PreviewServer;
let base: string;

test.beforeAll(async () => {
  server = await preview({ configFile: 'site/vite.config.ts', preview: { port: 0 } });
  base = server.resolvedUrls!.local[0];
});
test.afterAll(() => server.close());
test.beforeEach(({ context }) => fakeServices(context));

const paths = LANGS.flatMap((lang) => PAGE_IDS.map((page) => `${lang}/${PAGES[page].slug}`));
/** Words the website must not use: they promise what the game cannot. */
const NEVER = /ready to drive|\bpass(es|ed)?\b|certified|\bofficial\b|approved|licence-ready|safe driver/i;

function problems(page: Page): string[] {
  const found: string[] = [];
  page.on('pageerror', (error) => found.push(error.message));
  page.on('console', (message) => message.type() === 'error' && found.push(message.text()));
  page.on('response', (response) => response.status() >= 400 && found.push(`${response.status()} ${response.url()}`));
  return found;
}

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 360, height: 640 } });

  test('every page is complete HTML with its search tags', async ({ page }) => {
    const errors = problems(page);
    for (const path of paths) {
      await page.goto(base + path);
      const lang = path.slice(0, 2);
      await expect(page.locator('html'), path).toHaveAttribute('lang', lang);
      await expect(page.locator('h1'), path).toBeVisible();
      expect((await page.title()).length, `${path} title`).toBeLessThan(60);
      const description = await page.locator('meta[name="description"]').getAttribute('content');
      expect(description!.length, `${path} description`).toBeLessThan(155);
      await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute('href', new RegExp(`/${path}$`));
      for (const hreflang of [...LANGS, 'x-default']) {
        await expect(page.locator(`link[hreflang="${hreflang}"][rel="alternate"]`), path).toHaveCount(1);
      }
      for (const json of await page.locator('script[type="application/ld+json"]').allTextContents()) JSON.parse(json);
      await expect(page.locator('footer'), path).toContainText('mvd.kerala.gov.in');
      if (lang === 'en' && !path.includes('credits')) expect(await page.locator('body').innerText(), path).not.toMatch(NEVER);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} width`).toBeLessThanOrEqual(360);
    }
    expect(errors).toEqual([]);
  });

  test('the first view of the home page has the Play link', async ({ page }) => {
    for (const lang of LANGS) {
      await page.goto(`${base}${lang}/`);
      await expect(page.locator('a.play')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.btn.primary:visible')).toHaveCount(1);
    }
  });
});

const videoRequests = (page: Page): string[] => {
  const found: string[] = [];
  page.on('request', (request) => /\.(webm|mp4)$/.test(request.url()) && found.push(request.url()));
  return found;
};

test('the recording loads only once it is on screen', async ({ page }) => {
  const errors = problems(page);
  const asked = videoRequests(page);
  await page.goto(`${base}en/`, { waitUntil: 'networkidle' });
  expect(asked).toEqual([]);
  await page.locator('.clip').first().scrollIntoViewIfNeeded();
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: 'Pause the video' }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

for (const [name, setUp] of [
  ['reduced motion', (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' })],
  ['data saver', (page: Page) => page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))],
  ['a slow connection', (page: Page) => page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { effectiveType: '3g' } }))],
] as const) {
  test(`no recording with ${name}`, async ({ page }) => {
    const asked = videoRequests(page);
    await setUp(page);
    await page.goto(`${base}en/`);
    await page.locator('.clip').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    expect(asked).toEqual([]);
    await expect(page.locator('.clip img').first()).toBeVisible();
  });
}

test('Play opens the game', async ({ page }) => {
  const errors = problems(page);
  await page.goto(`${base}en/`);
  await page.locator('a.play').click();
  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('.screen-ask .row').first().click();
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('sitemap, robots and every link lead somewhere', async ({ page, request }) => {
  const sitemap = await (await request.get(`${base}sitemap.xml`)).text();
  for (const path of paths) expect(sitemap).toContain(`/${path}</loc>`);
  expect(sitemap).not.toContain('/play/');
  expect(await (await request.get(`${base}robots.txt`)).text()).toContain('sitemap.xml');

  const links = new Set<string>();
  for (const path of ['', ...paths]) {
    await page.goto(base + path);
    const found = await page.$$eval('a[href]', (all) => all.map((a) => (a as HTMLAnchorElement).href.split('#')[0]));
    found.filter((href) => href.startsWith(base)).forEach((href) => links.add(href));
  }
  for (const href of links) expect((await request.get(href)).status(), href).toBe(200);
});

/** Puts the built security policy on the pages; the preview server does not read `_headers`. */
async function withPolicy(page: Page): Promise<void> {
  const policy = readFileSync('dist-site/_headers', 'utf8').match(/Content-Security-Policy: (.*)/)![1];
  await page.route(`${base}**`, async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': policy } });
  });
}

async function startGame(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('.screen-ask .row').first().click();
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
}

const outside = (page: Page): string[] => {
  const found: string[] = [];
  page.on('request', (request) => /^https?:/.test(request.url()) && !request.url().startsWith(base) && found.push(request.url()));
  return found;
};

test('without a token or an ID nothing leaves the site', async ({ page }) => {
  test.skip(counting() || recording(), 'this build has a token or an ID');
  const sent = outside(page);
  await withPolicy(page);
  for (const path of ['', ...paths]) await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.goto(`${base}play/`, { waitUntil: 'networkidle' });
  await startGame(page);
  await expect(page.locator('script[data-cf-beacon], [data-consent], .consent')).toHaveCount(0);
  expect(sent).toEqual([]);
});

test('with a token the pages and the game are counted within the security policy', async ({ page }) => {
  test.skip(!counting(), 'this build has no token');
  const errors = problems(page);
  await withPolicy(page);
  for (const path of ['en/', 'play/']) {
    const report = page.waitForRequest(REPORT);
    await page.goto(base + path);
    expect((await report).postDataJSON()).toEqual({ token: expect.stringMatching(/^[0-9a-f]{32}$/), spa: false });
  }
  expect(errors).toEqual([]);
});

test('the privacy page says what this build does', async ({ page }) => {
  for (const lang of LANGS) {
    await page.goto(`${base}${lang}/privacy/`);
    await expect(page.locator('main')).toContainText(siteLines(counting(), recording())[lang]['privacy.sent_p'].text.slice(-60));
    await expect(page.locator('main')).toContainText(siteLines(counting(), recording())[lang]['privacy.lead'].text);
  }
});

for (const [name, key] of [
  ['Do Not Track', 'doNotTrack'],
  ['Global Privacy Control', 'globalPrivacyControl'],
] as const) {
  test(`no count with ${name}`, async ({ page }) => {
    await page.addInitScript((key) => Object.defineProperty(navigator, key, { value: key === 'doNotTrack' ? '1' : true }), key);
    const sent = outside(page);
    for (const path of ['en/', 'play/']) await page.goto(base + path, { waitUntil: 'networkidle' });
    expect(sent).toEqual([]);
  });
}

test('the game starts when the count is blocked', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(/cloudflareinsights/, (route) => route.abort('blockedbyclient'));
  await page.goto(`${base}play/`);
  await startGame(page);
  expect(errors).toEqual([]);
});

const toClarity = (page: Page): string[] => {
  const found: string[] = [];
  page.on('request', (request) => CLARITY.test(request.url()) && found.push(request.url()));
  return found;
};
const words = siteLines(false, true);
const RETURNING = { v: 1, lang: 'en', settings: {}, stars: { '1.1': 3 }, seenVariants: {}, finishedScenes: {}, tripLeg: 0 };
const returning = (page: Page) => page.addInitScript((save) => localStorage.setItem('driveaashan.save', save), JSON.stringify(RETURNING));
const cookies = async (page: Page) => (await page.context().cookies()).map((c) => c.name);

test.describe('the recording', () => {
  test.beforeEach(() => test.skip(!recording(), 'this build has no ID'));

  test('sends nothing before an answer, on a page or in the game', async ({ page }) => {
    const sent = toClarity(page);
    await withPolicy(page);
    for (const lang of LANGS) {
      await page.goto(`${base}${lang}/`, { waitUntil: 'networkidle' });
      await expect(page.locator('[data-consent="ask"]')).toBeVisible();
    }
    // A first visit goes to driving without the question; the next one has it on the title.
    await page.goto(`${base}play/`);
    await expect(page.getByRole('button', { name: 'English' })).toBeVisible();
    await expect(page.locator('.consent')).toHaveCount(0);
    await returning(page);
    await page.goto(`${base}play/`, { waitUntil: 'networkidle' });
    await expect(page.locator('.title-screen .consent')).toBeVisible();
    expect(sent).toEqual([]);
  });

  test('the question covers neither the name, the choices nor Play', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    for (const lang of LANGS) {
      await page.goto(`${base}${lang}/`);
      await expect(page.locator('[data-consent="ask"]')).toBeVisible();
      await expect(page.locator('a.play')).toBeInViewport({ ratio: 1 });
    }
    await returning(page);
    for (const [width, height] of [[360, 640], [640, 360]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto(`${base}play/`);
      const card = (await page.locator('.title-screen .consent').boundingBox())!;
      for (const other of await page.locator('.title-screen .post .btn, .title-screen .title-settings button, .title-screen .screen-start').all()) {
        const box = (await other.boundingBox())!;
        const over = Math.min(card.x + card.width, box.x + box.width) > Math.max(card.x, box.x) && Math.min(card.y + card.height, box.y + box.height) > Math.max(card.y, box.y);
        expect(over, `${width}: ${await other.innerText()}`).toBe(false);
      }
    }
  });

  test('starts after yes, within the security policy, and stops after no', async ({ page }) => {
    const errors = problems(page);
    const sent = toClarity(page);
    await withPolicy(page);
    await page.goto(`${base}en/`);
    const collected = page.waitForRequest(/clarity\.ms\/collect/);
    await page.locator('[data-consent="ask"] [data-answer="yes"]').click();
    await collected;
    await expect(page.locator('[data-consent="ask"]')).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('data-clarity-mask', 'true');
    expect(await page.evaluate('window.clarityCalls.map((call) => [...call])')).toEqual([
      ['consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }],
    ]);
    expect(await cookies(page)).toContain('_clck');

    await page.goto(`${base}en/privacy/`);
    const no = page.locator('[data-consent="choice"] [data-answer="no"]');
    await expect(page.locator('[data-answer="yes"]:visible')).toHaveAttribute('aria-pressed', 'true');
    await no.click();
    await expect(no).toHaveAttribute('aria-pressed', 'true');
    expect(await cookies(page)).not.toContain('_clck');
    sent.length = 0;
    await returning(page);
    for (const path of ['en/', 'play/']) await page.goto(base + path, { waitUntil: 'networkidle' });
    await expect(page.locator('.consent')).toHaveCount(0);
    expect(sent).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('is asked in the game, and the answer can be changed in the privacy screen', async ({ page }) => {
    const sent = toClarity(page);
    await returning(page);
    await page.goto(`${base}play/`);
    await page.locator('.consent').getByRole('button', { name: words.en['consent.no'].text }).click();
    await expect(page.locator('.consent')).toHaveCount(0);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Privacy', exact: true }).click();
    const yes = page.locator('.screen-privacy .consent').getByRole('button', { name: words.en['consent.yes'].text });
    await expect(yes).toHaveAttribute('aria-pressed', 'false');
    expect(sent).toEqual([]);
    await yes.click();
    await expect.poll(() => sent.length).toBeGreaterThan(0);
  });

  test('a friends link is not recorded', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('driveaashan.clarity', 'yes'));
    const sent = toClarity(page);
    await page.goto(`${base}play/#f1.abc`, { waitUntil: 'networkidle' });
    expect(sent).toEqual([]);
  });

  test('the game starts when the recording is blocked', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem('driveaashan.clarity', 'yes'));
    await page.route(CLARITY, (route) => route.abort('blockedbyclient'));
    await page.goto(`${base}play/`);
    await startGame(page);
    expect(errors).toEqual([]);
  });
});
