/** Pictures of the busy road, careful and careless. */
import { PHONE, sizeName, UPRIGHT, type Lang, type Size, type Album } from './album.ts';
import type { Drives } from './drives.ts';
import { board, carryOn, drivePass, LANGS, SECOND, settled, SETTLE, tells, type Job, type Kit } from './kit.ts';
import { advance, moment, setFeed, wait } from './page.ts';

export function busyJob(kit: Kit, album: Album, drives: Drives, scene: string, lang: Lang, size: Size): Job {
  const { visit } = kit;
  return [`busy ${scene} ${lang} ${sizeName(size)}`, async () => {
    const page = await visit({ lang, size, stars: { '1.1': 1, '1.4': 1 }, query: `&busy&seed=1&scene=${scene}` });
    await board(page, LANGS.indexOf(lang)).click();
    await settled(page);
    const how = `Route map, More, Busy road (\`?busy&scene=${scene}\`)`;
    let n = 0;
    await setFeed(page, drives[`busy/${scene}`]![0]!.map((input) => ({ ...input })));
    await drivePass(page, 120 * SECOND, async (m, last) => album.take(page, 'busy', `${scene}-careful-${++n}-${m.phase === 'done' ? 'lesson' : m.near ? 'near' : 'line'}`, lang, `careful driver: ${tells(m, last)}`, how));
    if (scene === 'walkers' && (await moment(page)).phase === 'done') {
      await carryOn(page);
      await wait(page, 900);
      await album.take(page, 'busy', 'summary', lang, 'the end of a busy drive', how, size === PHONE ? [UPRIGHT] : []);
    }
    await page.context().close();
  }];
}

/** The same scene with a foot flat on the accelerator: the instructor's stop, or the lesson after it. */
export function busyCarelessJob(kit: Kit, album: Album, scene: string, lang: Lang): Job {
  const { visit } = kit;
  return [`busy ${scene} careless ${lang}`, async () => {
    const page = await visit({ lang, size: PHONE, stars: { '1.1': 1, '1.4': 1 }, query: `&busy&seed=1&scene=${scene}` });
    await board(page, LANGS.indexOf(lang)).click();
    await settled(page);
    const how = `Busy road, \`scene=${scene}\`, accelerator held down`;
    const take = (name: string, shows: string, more: Size[] = []) => album.take(page, 'busy', `${scene}-careless-${name}`, lang, shows, how, more);
    await setFeed(page, 'flat');
    let said: string | null = null;
    let part = 0;
    for (let i = 0; i < 40; i++) {
      const m = await advance(page, 10 * SECOND);
      if (m.phase === 'done' || m.phase === 'card') {
        await wait(page, 2600);
        await take(m.phase === 'done' ? 'lesson' : 'card', m.phase === 'done' ? `the lesson \`${m.hint}\`` : 'the mistake card');
        break;
      }
      if (m.phase !== 'stop') continue;
      if (m.stop && m.stop !== said) {
        said = m.stop;
        await wait(page, SETTLE);
        await take(`stop-${++part}`, "the instructor's stop: who speaks and what", part === 1 && scene === 'fastBus' ? [UPRIGHT] : []);
      } else if (!m.changed) {
        // Nothing more comes by itself: the button answers, and at last drives on.
        const button = page.locator('.screen-stop button').first();
        await button.click();
        await wait(page, SETTLE);
        const { phase, stop } = await moment(page);
        if (phase !== 'stop') {
          await take('after-stop', 'back on the road after the stop');
          break;
        }
        said = stop;
        await take(`stop-${++part}`, "the instructor's stop: after the button", scene === 'fastBus' ? [UPRIGHT] : []);
      }
    }
    await page.context().close();
  }];
}
