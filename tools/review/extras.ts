/** With friends, the character who rides along, Sayippu's drives, "Their seat" and the parking helper. */
import type { Page } from '@playwright/test';
import { park, panel, press, sheet, text } from '../../tests/browser/friends.ts';
import { PHONE, sizeName, UPRIGHT, type Album, type Lang, type Size } from './album.ts';
import type { Drives } from './drives.ts';
import { board, carryOn, drivePass, LANGS, scrollThrough, SECOND, settled, SETTLE, type Job, type Kit } from './kit.ts';
import { advance, release, setFeed, wait } from './page.ts';

/** The recorded drives these groups need. */
export const EXTRA_DRIVES: Record<string, string> = { company: '1.2', helper: 'park.1' };

const VISITS: [Lang, Size][] = [...LANGS.map((lang): [Lang, Size] => [lang, PHONE]), ['en', UPRIGHT]];

const taker = (album: Album, group: string, lang: Lang, how: string) => (page: Page, name: string, shows: string) =>
  album.take(page, group, name, lang, shows, how);

async function shown(page: Page, selector: string, timeout = 30_000): Promise<void> {
  await page.locator(selector).first().waitFor({ timeout });
  await wait(page, SETTLE);
}

const sheetScroll = (page: Page, take: (part: number) => Promise<void>) => scrollThrough(page, '.screen-friends .screen-body', take);

function turnsJob(kit: Kit, album: Album, lang: Lang, size: Size): Job {
  return [`friends turns ${lang} ${sizeName(size)}`, async () => {
    const t = text(lang);
    const take = taker(album, 'friends', lang, 'Route map, More, With friends, Take turns');
    const page = await kit.visit({ lang, size, stars: { '1.1': 1 } });
    await board(page, 1).click();
    await page.locator('.map-more').click();
    await shown(page, '.screen-more .row');
    await take(page, 'turns-01-more', 'the parts, with "With friends"');
    await panel(page);
    await wait(page, SETTLE);
    await take(page, 'turns-02-panel', 'what can be done with friends');
    await press(page, t('turns'));
    await wait(page, 400);
    await take(page, 'turns-03-who', 'who plays');
    await press(page, t('next'));
    await wait(page, 400);
    await take(page, 'turns-04-which', 'which bay');
    // One round, so that two turns reach the results.
    for (const rounds of [2, 3]) await press(page, t('rounds').replace('{n}', String(rounds)));
    await press(page, t('card_reverseBay'));
    for (let turn = 1; turn <= 2; turn++) {
      await shown(page, '.screen-friends .friend-hold');
      await take(page, `turns-05-pass-${turn}`, 'the phone is handed over');
      await sheet(page).locator('.friend-hold').click({ delay: 900 });
      await shown(page, '.friend-stop');
      await wait(page, 1600);
      await take(page, `turns-06-drive-${turn}`, 'the contest drive, with "I stop here"');
      if (turn === 1) await park(page, 'reverseBay');
      else await page.keyboard.press('KeyI');
    }
    await shown(page, '.screen-friends .friend-table');
    await take(page, 'turns-07-results', 'one parked, one stopped: the results');
    await sheetScroll(page, (part) => take(page, `turns-07-results-scrolled-${part}`, 'the results, scrolled'));
    await page.context().close();
  }];
}

function linkJob(kit: Kit, album: Album, lang: Lang, size: Size): Job {
  return [`friends link ${lang} ${sizeName(size)}`, async () => {
    const t = text(lang);
    const take = taker(album, 'friends', lang, 'With friends, Send a bay, and the link opened by a friend');
    const page = await kit.visit({ lang, size, stars: { '1.1': 1 } });
    await page.goto('/?test#f1.pAAAA');
    await shown(page, '.screen-friends');
    await take(page, 'link-00-bad', 'a link that cannot be read');
    await panel(page);
    await press(page, t('send'));
    await wait(page, 400);
    await take(page, 'link-01-cards', 'which bay to send');
    await press(page, t('card_reverseBay'));
    await shown(page, '.friend-stop');
    await take(page, 'link-02-drive', 'the drive that will be sent');
    await park(page, 'reverseBay');
    await shown(page, '.screen-friends textarea');
    await take(page, 'link-03-send', 'the words with the challenge link');
    const url = (await sheet(page).locator('textarea').inputValue()).split(' ').at(-1)!;
    await press(page, t('qr'));
    await shown(page, '.screen-friends .friend-qr');
    await take(page, 'link-04-qr', 'the link as a QR code');
    await page.context().close();

    const friend = await kit.visit({ lang, size, stars: { '1.1': 1 } });
    await friend.goto(url.replace('/#', '/?test#'));
    await shown(friend, '.screen-friends');
    await take(friend, 'link-05-invite', 'the link opened by a friend');
    await press(friend, t('try'));
    await park(friend, 'reverseBay');
    await shown(friend, '.screen-friends .friend-table');
    await take(friend, 'link-06-compare', 'both ways side by side');
    await sheetScroll(friend, (part) => take(friend, `link-06-compare-scrolled-${part}`, 'the comparison, scrolled'));
    await press(friend, t('keep'));
    await press(friend, t('send_back'));
    await wait(friend, SETTLE);
    await take(friend, 'link-07-send-back', 'the answer to send back');
    await sheet(friend).locator('.screen-actions .btn').first().click();
    await sheet(friend).locator('.screen-actions .btn').first().click();
    await press(friend, t('kept'));
    await wait(friend, SETTLE);
    await take(friend, 'link-08-kept', 'the results kept');
    await friend.context().close();
  }];
}

function companyJob(kit: Kit, album: Album, drives: Drives, lang: Lang, size: Size): Job {
  return [`company ${lang} ${sizeName(size)}`, async () => {
    const take = taker(album, 'company', lang, 'Settings, Who rides along: Ammavan, then level 1.2');
    const stars = { '1.1': 1 };
    const settings = { company: 'ammavan' };
    const menu = await kit.visit({ lang, size, stars, settings });
    await menu.locator('.title-settings button').click();
    await menu.locator('.screen-settings section').first().waitFor();
    await menu.locator('.screen-settings section', { hasText: lang === 'en' ? 'Who rides along' : /അമ്മാവൻ/ }).scrollIntoViewIfNeeded();
    await wait(menu, SETTLE);
    await take(menu, '1-setting', 'the choice of who rides along');
    await menu.context().close();

    const page = await kit.visit({ lang, size, stars, settings, opened: true, query: '&variant=0' });
    await kit.openLevel(page, '1.2');
    let n = 0;
    const said = async (when: string) => {
      if (await page.locator('.aside-line').first().isVisible()) await take(page, `2-aside-${++n}`, `Ammavan's word ${when}`);
    };
    for (const [at, inputs] of drives['1.2']!.entries()) {
      await page.evaluate(() => void ((window as any).session.run.world.config.pathHelp = 'full'));
      await setFeed(page, inputs.map((input) => ({ ...input })));
      const end = await drivePass(page, inputs.length + 20 * SECOND, async () => said('in the drive'));
      if (end.phase === 'done') {
        await carryOn(page);
        if (at < drives['1.2']!.length - 1) await settled(page);
      } else if (end.phase === 'rolled') await settled(page);
      else break;
    }
    await shown(page, '.screen-results');
    await wait(page, 1200);
    await take(page, '3-results', 'the results with a companion chosen');
    await scrollThrough(page, '.screen-results .screen-body', (part) => take(page, `3-results-scrolled-${part}`, 'the results, scrolled to the companion'));
    if (!n && !(await page.locator('.screen-results .aside-line').count())) album.failures.push(`company ${lang}: the companion said nothing in the drive or on the results`);
    await page.context().close();

    const careless = await kit.visit({ lang, size, stars, settings, opened: true, query: '&variant=0' });
    await kit.openLevel(careless, '1.2');
    await setFeed(careless, 'flat');
    await drivePass(careless, 90 * SECOND, async () => {});
    await wait(careless, 1600);
    await take(careless, '4-card', 'the mistake card with a companion chosen');
    await careless.context().close();
  }];
}

function coachJob(kit: Kit, album: Album, lang: Lang, size: Size): Job {
  return [`coach ${lang} ${sizeName(size)}`, async () => {
    const take = taker(album, 'coach', lang, 'Route map, More, Sayippu drives, you brake');
    const page = await kit.visit({ lang, size, stars: { '1.1': 1 }, query: '&coach' });
    const pick = page.locator('.screen-coach .screen-body button');
    await shown(page, '.screen-coach');
    await take(page, '1-menu', 'the two choices');
    await pick.nth(1).click();
    for (let at = 1; at <= 3; at++) {
      await wait(page, 500);
      await take(page, `2-notebook-${at}-guesses`, 'the signal notebook: two guesses');
      await page.locator('.screen-coach .choices button').first().click();
      await wait(page, 400);
      await take(page, `2-notebook-${at}-answered`, 'the signal notebook: after a choice');
      await page.locator('.screen-coach .screen-actions .btn.primary').click();
    }
    await shown(page, '.screen-coach');
    await pick.nth(0).click();
    await wait(page, 2500);
    await take(page, '3-drive', 'he drives, the only control is the brake');
    await shown(page, '.screen-coach-late', 90_000);
    await take(page, '4-late', 'nobody braked: the card');
    await page.locator('.screen-coach-late .screen-actions .btn.primary').click();
    // The learner's foot: on whenever he is faster than a walk and a half.
    await page.evaluate(() => {
      const game = window as any;
      const read = game.input.read.bind(game.input);
      game.input.read = (dt: number) => ({ ...read(dt), brake: parseFloat(document.querySelector('.hud-speed')?.textContent ?? '0') > 9 ? 0.4 : 0 });
    });
    await shown(page, '.screen-coach .reasons', 120_000);
    await take(page, '5-why', 'why did we slow');
    await page.locator('.reason').nth(1).click();
    await wait(page, 400);
    await take(page, '5-why-wrong', 'a reason looked at again');
    await page.locator('.reason').nth(0).click();
    await wait(page, 400);
    await take(page, '5-why-right', 'the right reason');
    await page.context().close();
  }];
}

function seatJob(kit: Kit, album: Album, lang: Lang, size: Size): Job {
  return [`theirseat ${lang} ${sizeName(size)}`, async () => {
    const take = taker(album, 'theirseat', lang, 'Level 1.4, accelerator held down, "See it again"');
    const page = await kit.visit({ lang, size, opened: true, stars: { '1.1': 1 }, query: '&variant=0' });
    await kit.openLevel(page, '1.4');
    await setFeed(page, 'flat');
    await drivePass(page, 90 * SECOND, async () => {});
    await wait(page, 1600);
    await take(page, '1-card', 'the mistake card');
    await release(page);
    await page.locator('.screen-rewind .see').click();
    await shown(page, '.screen-replay .foot-mark', 60_000);
    await take(page, '2-my-seat', 'the replay from the own seat');
    await page.locator('.screen-replay .seat').click();
    await wait(page, 1600);
    await take(page, '3-their-seat', 'the replay from their seat');
    await page.locator('.screen-replay button.tap').click();
    await page.waitForFunction(() => !document.querySelector('.screen-replay button.tap'), undefined, { timeout: 60_000 });
    await wait(page, SETTLE);
    await take(page, '4-their-seat-end', 'the end of their view');
    await page.context().close();
  }];
}

function helperJob(kit: Kit, album: Album, drives: Drives, lang: Lang, size: Size): Job {
  return [`helper ${lang} ${sizeName(size)}`, async () => {
    const take = taker(album, 'helper', lang, 'Route map, More, Parking, level park.1');
    const page = await kit.visit({ lang, size, opened: true, stars: { '1.1': 1, '1.4': 1 }, query: '&variant=0' });
    await kit.openLevel(page, 'park.1');
    await advance(page, SECOND);
    await shown(page, '.yard-walk');
    await take(page, '1-walk-button', 'standing: "Get down and look" is offered');
    await page.locator('.yard-walk').click();
    await wait(page, 1600);
    await take(page, '2-walking', 'outside the car, looking');
    await page.locator('.yard-walk').click();
    await wait(page, 1600);
    for (const [at, inputs] of drives['park.1']!.entries()) {
      await page.evaluate(() => void ((window as any).session.run.world.config.pathHelp = 'off'));
      await setFeed(page, inputs.map((input) => ({ ...input })));
      const seen = new Set<string>();
      for (let steps = 0; steps < inputs.length + 20 * SECOND; ) {
        const m = await advance(page, 30);
        steps += m.steps;
        if (m.phase === 'done' || m.phase === 'card') break;
        const helper = page.locator('.yard-helper');
        const state = (await helper.count()) ? await helper.getAttribute('data-state') : null;
        if (!state || seen.has(state)) continue;
        seen.add(state);
        await wait(page, SETTLE);
        await take(page, `3-part-${at + 1}-helper-${state}`, `reversing, the helper's sign: ${state}`);
      }
      if (seen.size < 2) album.failures.push(`helper ${lang} part ${at + 1}: helper states seen: ${[...seen].join(', ') || 'none'}`);
      // One part with both of his calls is enough.
      break;
    }
    await page.context().close();
  }];
}

export function extraJobs(kit: Kit, album: Album, drives: Drives): [group: string, jobs: Job[]][] {
  const each = (make: (lang: Lang, size: Size) => Job): Job[] => VISITS.map(([lang, size]) => make(lang, size));
  return [
    ['friends', [...each((lang, size) => turnsJob(kit, album, lang, size)), ...each((lang, size) => linkJob(kit, album, lang, size))]],
    ['company', each((lang, size) => companyJob(kit, album, drives, lang, size))],
    ['coach', each((lang, size) => coachJob(kit, album, lang, size))],
    ['theirseat', each((lang, size) => seatJob(kit, album, lang, size))],
    ['helper', each((lang, size) => helperJob(kit, album, drives, lang, size))],
  ];
}
