/** Pictures of a level: the careful drive and the mistake cards. */
import { PATH_HELP } from '../../tests/browser/levels/record.ts';
import { PHONE, sizeName, UPRIGHT, type Lang, type Size, type Album } from './album.ts';
import { PARKING, RIDES, TOWN_HELP, type Drives } from './drives.ts';
import { act, carryOn, drivePass, scrollThrough, SECOND, settled, SETTLE, slug, tells, type Job, type Kit } from './kit.ts';
import { advance, moment, setFeed, wait } from './page.ts';

const EXTRA = new Set(['1.1', '1.2', '1.4', '2w.1', 'park.1']);

/** A whole level as a careful driver: every start, line, glow and end, then the results. */
export function levelJob(kit: Kit, album: Album, drives: Drives, id: string, lang: Lang, size: Size): Job {
  const { visit, openLevel } = kit;
  const group = id.startsWith('2w') ? 'two-wheelers' : id.startsWith('park') ? 'parking' : 'levels';
  return [`${id} careful ${lang} ${sizeName(size)}`, async () => {
    const vehicle = RIDES[id];
    const page = await visit({ lang, size, opened: true, stars: { '1.1': 1, '1.2': 1, '1.3': 1, '1.4': 1, '1.5': 1 }, settings: vehicle ? { vehicle } : {}, query: '&variant=0' });
    await openLevel(page, id);
    const how = `Route map, ${PARKING.includes(id) ? 'More, Parking, ' : ''}level ${id}`;
    const more = (key: boolean): Size[] => (key && size === PHONE && lang === 'en' && EXTRA.has(id) ? [UPRIGHT] : []);
    let n = 0;
    const take = (what: string, shows: string, far = false) =>
      album.take(page, group, `${id}-${String(++n).padStart(2, '0')}-${what}`, lang, shows, how, more(far));

    if (id === '1.1') {
      await take('first-drive-start', 'the first drive before the first touch', true);
      await setFeed(page, 'box');
      const first = await drivePass(page, 60 * SECOND, async (m, last) => take(`first-drive-${m.phase === 'done' ? 'end' : slug(m.hint ?? 'road')}`, `the first drive: ${tells(m, last)}`));
      if (first.phase === 'done') await carryOn(page);
      await settled(page);
    }
    const lines = new Set<string>();
    for (const [at, inputs] of drives[id]!.entries()) {
      const { pass } = await moment(page);
      await take(`${pass}-start`, `part ${pass} before the first touch`, at === 0);
      await page.evaluate((help) => void ((window as any).session.run.world.config.pathHelp = help), TOWN_HELP[id]?.[at] ?? PATH_HELP[id] ?? (id === 'park.3' ? 'off' : 'full'));
      await setFeed(page, inputs.map((input) => ({ ...input })));
      let met = false;
      const end = await drivePass(page, inputs.length + 20 * SECOND, async (m, last) => {
        const key = `${m.hint}|${m.glow}`;
        const news = m.phase === 'done' || !lines.has(key) || (m.near && !met);
        if (!news) return;
        met ||= m.near;
        const first = lines.size === 0;
        lines.add(key);
        await take(`${pass}-${m.phase === 'done' ? 'end' : slug([m.hint?.split('.').pop(), m.glow && `glow ${m.glow}`, m.near && 'near'].filter(Boolean).join(' ') || 'road')}`, `part ${pass}: ${tells(m, last)}`, first || (at === 0 && m.phase === 'done'));
      });
      if (end.phase === 'rolled') {
        await settled(page);
        continue;
      }
      if (end.phase !== 'done') {
        album.failures.push(`${id} ${pass} ${lang}: the recorded drive ended "${end.phase}", so later parts have no pictures`);
        await page.context().close();
        return;
      }
      const second = await advance(page, 5 * SECOND);
      if (second.changed) {
        await wait(page, SETTLE);
        await take(`${pass}-end-line`, `part ${pass}: after the reveal, line \`${second.hint}\``);
      }
      await carryOn(page);
      if (at < drives[id]!.length - 1) await settled(page);
    }
    await page.locator('.screen-results').waitFor();
    await wait(page, 1800);
    await album.take(page, group, `${id}-90-results`, lang, 'the results of a careful drive', how, size === PHONE ? [UPRIGHT] : []);
    await scrollThrough(page, '.screen-results .screen-body', (part) => album.take(page, group, `${id}-91-results-scrolled-${part}`, lang, 'the results, scrolled down', how));
    await page.context().close();
  }];
}

/** The same level with a foot flat on the accelerator: the mistake card of each part. */
export function mistakeJob(kit: Kit, album: Album, drives: Drives, id: string, lang: Lang): Job {
  const { visit, openLevel } = kit;
  const group = id.startsWith('2w') ? 'two-wheelers' : id.startsWith('park') ? 'parking' : 'mistakes';
  return [`${id} mistakes ${lang}`, async () => {
    const vehicle = RIDES[id];
    const page = await visit({ lang, size: PHONE, opened: true, stars: { '1.1': 1 }, settings: vehicle ? { vehicle } : {}, query: '&variant=0' });
    await openLevel(page, id);
    const how = `Level ${id}, accelerator held down`;
    if (id === '1.1') {
      await setFeed(page, 'flat');
      let first = await drivePass(page, 60 * SECOND, async () => {});
      if (first.phase === 'card') {
        // "Try again" comes after two seconds.
        await wait(page, 1600);
        await album.take(page, group, `${id}-first-drive-missed`, lang, 'the first drive, past the box', how);
        await act(page, 'retry');
        await setFeed(page, 'box');
        first = await drivePass(page, 60 * SECOND, async () => {});
      }
      if (first.phase === 'done') await carryOn(page);
      else if (first.phase !== 'rolled') return void album.failures.push(`${id} ${lang}: the first drive did not end`);
      await settled(page);
    }
    let shown = false;
    for (const [at, inputs] of drives[id]!.entries()) {
      const { pass } = await moment(page);
      let rolled = false;
      for (let count = 1; count <= 4; count++) {
        await setFeed(page, 'flat');
        const end = await drivePass(page, 90 * SECOND, async () => {});
        rolled = end.phase === 'rolled';
        if (end.phase !== 'card') break;
        // "Try again" comes after two seconds.
        await wait(page, 1600);
        await album.take(page, group, `${id}-${pass}-card-${count}`, lang, `part ${pass}: the ${['first', 'second', 'third', 'fourth'][count - 1]} mistake card`, how, count === 1 && !shown ? [UPRIGHT] : []);
        // The later cards offer more, which one level is enough to show.
        if (id !== '1.2' || shown) break;
        if (count < 4) {
          await act(page, 'retry');
          await wait(page, SETTLE);
        }
        if (count === 1) await album.take(page, group, `${id}-${pass}-again`, lang, `part ${pass}: after "Try again"`, how);
      }
      const now = await moment(page);
      if (now.phase === 'card') {
        shown = true;
        await act(page, 'help');
        await settled(page);
        await page.evaluate((help) => {
          const { config } = (window as any).session.run.world;
          Object.assign(config, { assisted: false, pathHelp: help });
        }, PATH_HELP[id] ?? 'full');
        await setFeed(page, inputs.map((input) => ({ ...input })));
        rolled = (await drivePass(page, inputs.length + 20 * SECOND, async () => {})).phase === 'rolled';
      }
      if (rolled) {
        await settled(page);
        continue;
      }
      if ((await moment(page)).phase !== 'done') {
        if (at < drives[id]!.length - 1) album.failures.push(`${id} ${pass} ${lang}: no way past this part after its mistake, so later parts have no mistake card`);
        break;
      }
      await album.take(page, group, `${id}-${pass}-noted`, lang, `part ${pass}: its end after a careless drive`, how);
      await carryOn(page);
      if (at < drives[id]!.length - 1) await settled(page);
      else {
        await page.locator('.screen-results').waitFor();
        await wait(page, 1800);
        await album.take(page, group, `${id}-results-few-stars`, lang, 'the results after mistakes', how, [UPRIGHT]);
      }
    }
    await page.context().close();
  }];
}
