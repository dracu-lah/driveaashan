/** Pictures of the title, the route map, settings, pause and notices. */
import type { Page } from '@playwright/test';
import { sizeName, type Lang, type Size, type Album } from './album.ts';
import { board, LANGS, ready, scrollThrough, SECOND, settled, SETTLE, type Job, type Kit } from './kit.ts';
import { advance, release, setFeed, wait } from './page.ts';

const SAVE_KEY = 'driveaashan.save';

export function menuJobs(kit: Kit, album: Album, lang: Lang, size: Size): Job[] {
  const { visit } = kit;
  const name = `${lang} ${sizeName(size)}`;
  const taker = (page: Page, how: string) => (file: string, shows: string) => album.take(page, 'menus', file, lang, shows, how);
  const escape = (page: Page) => page.keyboard.press('Escape').then(() => wait(page, 350));
  const MID = { '1.1': 3, '1.2': 2, '1.3': 1 };
  const ALL = { '1.1': 3, '1.2': 3, '1.3': 3, '1.4': 3, '1.5': 3, '1.6': 3 };
  return [
    [`menus first visit ${name}`, async () => {
      const page = await visit({ lang: null, size });
      const take = taker(page, 'Opened the link for the first time');
      if (lang === 'en') await take('01-first-visit', 'the title at the first visit');
      await board(page, LANGS.indexOf(lang)).click();
      await wait(page, 1600);
      await take('02-first-drive', 'the first drive, straight after the language');
      await page.context().close();
    }],
    [`menus map ${name}`, async () => {
      const fresh = await visit({ lang, size });
      let take = taker(fresh, 'A second visit without stars');
      await take('03-title-no-stars', 'the title of a later visit');
      await board(fresh, 1).click();
      await wait(fresh, 400);
      await take('04-map-no-stars', 'the route map of a new player');
      await fresh.locator('.stop').first().click();
      await wait(fresh, 400);
      await take('05-level-card-new', 'the card of the first level');
      await escape(fresh);
      await fresh.locator('.stop.locked').first().click();
      await wait(fresh, 400);
      await take('06-level-card-locked', 'the card of a locked level');
      await fresh.context().close();

      const page = await visit({ lang, size, stars: MID });
      take = taker(page, 'A later visit with stars on three levels');
      await take('07-title', 'the title with an offer of the next level');
      await page.evaluate(() => window.dispatchEvent(new Event('beforeinstallprompt')));
      await wait(page, 300);
      await take('08-title-install', 'the title when the app can be installed');
      await board(page, 1).click();
      await wait(page, 400);
      await take('09-map', 'the route map, three levels done');
      await page.locator('.stop').nth(1).click();
      await wait(page, 400);
      await take('11-level-card-done', 'the card of a finished level');
      if (await page.locator('.screen-level .screen-body').count()) await scrollThrough(page, '.screen-level .screen-body', (part) => take(`11-level-card-done-scrolled-${part}`, 'the same card, scrolled'));
      await escape(page);
      await page.locator('.map-more').click();
      await wait(page, 400);
      await take('12-more', 'the four parts');
      await page.context().close();

      const done = await visit({ lang, size, stars: ALL });
      take = taker(done, 'A later visit with every star');
      await board(done, 1).click();
      await wait(done, 400);
      await take('14-map-all-stars', 'the route map with every star');
      await done.locator('.map-more').click();
      await wait(done, 400);
      await take('15-more-all', 'the four parts, busy road open');
      await done.locator('.screen-more .row').nth(-3).click();
      await take('16-parking-list', 'the parking levels');
      await scrollThrough(done, '.screen-more .screen-body', (part) => take(`16-parking-list-scrolled-${part}`, 'the parking levels, scrolled'));
      await escape(done);
      await escape(done);
      await done.locator('.route-map .vehicle').click();
      await wait(done, 400);
      await take('17-vehicles', 'the vehicle list');
      await scrollThrough(done, '.screen-vehicles .screen-body', (part) => take(`17-vehicles-scrolled-${part}`, 'the vehicle list, scrolled'));
      await done.locator('.screen-vehicles .row').nth(2).click();
      await wait(done, 400);
      await take('18-map-scooter', 'the map of the scooter');
      await done.context().close();
    }],
    [`menus settings ${name}`, async () => {
      const page = await visit({ lang, size, stars: MID });
      const take = taker(page, 'Title, Settings');
      await page.locator('.title-settings .gear-button').last().click();
      await wait(page, 400);
      await take('20-settings-1', 'settings from the top');
      await scrollThrough(page, '.screen-settings .screen-body', (part) => take(`20-settings-${part}`, 'settings, scrolled'));
      const last = page.locator('.screen-settings section').nth(-2);
      await last.locator('.btn').first().click();
      await wait(page, 300);
      await take('21-settings-erase', 'erasing asks first');
      await page.locator('.screen-settings section').last().locator('.btn', { hasText: lang === 'en' ? 'Privacy' : 'സ്വകാര്യത' }).click();
      await wait(page, 400);
      await take('22-privacy', 'the privacy text');
      await page.context().close();
    }],
    [`menus pause ${name}`, async () => {
      const page = await visit({ lang, size, stars: MID, query: '&variant=0' });
      const take = taker(page, 'Title, Continue, then Pause');
      await board(page, 0).click();
      await settled(page);
      await setFeed(page, 'flat');
      await advance(page, 3 * SECOND);
      await release(page);
      await page.locator('.control-pause').click();
      await wait(page, 400);
      await take('23-pause', 'pause in a drive');
      await page.context().close();
    }],
    [`menus notices ${name}`, async () => {
      const page = await visit({ lang, size });
      const take = taker(page, 'A phone with a record of a newer version');
      await page.evaluate((key) => localStorage.setItem(key, '{"v":99}'), SAVE_KEY);
      await page.reload();
      await ready(page);
      await wait(page, SETTLE);
      if (lang === 'en') await take('24-title-newer-save', 'the title when progress cannot be read');
      await page.context().close();
      const slow = await visit({ lang, size });
      await slow.route('**/*.js', async (route) => {
        await new Promise((done) => setTimeout(done, 2500));
        await route.continue();
      });
      await slow.reload({ waitUntil: 'commit' });
      await slow.waitForTimeout(1200);
      if (lang === 'en') await album.take(slow, 'menus', '00-loading', lang, 'what is on screen while the game loads', 'A slow connection');
      await slow.context().close();
    }],
  ];
}
