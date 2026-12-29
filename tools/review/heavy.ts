/** The auto-rickshaw, bus and lorry levels: map card, each part started, driven and ended, results, mistake cards. */
import type { Page } from '@playwright/test';
import { YARD } from '../../tests/drive/bus/finish.ts';
import { PHONE, sizeName, UPRIGHT, type Album, type Lang, type Size } from './album.ts';
import type { Drives } from './drives.ts';
import { carryOn, drivePass, LANGS, SECOND, settled, SETTLE, tells, type Job, type Kit } from './kit.ts';
import { advance, moment, setFeed, wait, type Moment } from './page.ts';

/** Where in a part's drive its two moments are taken. */
const MOMENTS = [0.35, 0.7];
/** One level of each vehicle shows its mistake card. */
const CARDS = ['auto.2', 'bus.2', 'lorry.4'];

const vehicleOf = (id: string): string => id.split('.')[0]!;

const open = (kit: Kit, id: string, lang: Lang, size: Size) =>
  kit.visit({ lang, size, opened: true, settings: { vehicle: vehicleOf(id) }, query: '&variant=0' });

/** Drives on until this many steps of the part are behind, or it has ended. */
async function driveTo(page: Page, from: number, to: number): Promise<{ steps: number; end: Moment }> {
  let steps = from;
  const { scene } = await moment(page);
  for (;;) {
    const m = await advance(page, Math.max(1, Math.min(to - steps, 10 * SECOND)));
    steps += m.steps;
    if (m.scene !== scene) return { steps, end: { ...m, phase: 'rolled' } };
    if (steps >= to || m.phase === 'done' || m.phase === 'card') return { steps, end: m };
  }
}

function levelJob(kit: Kit, album: Album, drives: Drives, id: string, lang: Lang, size: Size): Job {
  return [`${id} careful ${lang} ${sizeName(size)}`, async () => {
    const group = vehicleOf(id);
    const page = await open(kit, id, lang, size);
    const how = `Route map of the ${group}, level ${id}`;
    let n = 0;
    const take = (what: string, shows: string) => album.take(page, group, `${id}-${String(++n).padStart(2, '0')}-${what}`, lang, shows, how);

    await kit.openLevel(page, id, () => take('map-card', 'the card of the level on the map'));
    for (const [at, inputs] of drives[id]!.entries()) {
      const { pass } = await moment(page);
      await take(`${pass}-start`, `part ${pass} before the first touch`);
      await page.evaluate((help) => void ((window as any).session.run.world.config.pathHelp = help), YARD.has(`${id} ${pass}`) ? 'off' : 'full');
      await setFeed(page, inputs.map((input) => ({ ...input })));
      let steps = 0;
      let end: Moment | undefined;
      for (const [which, share] of MOMENTS.entries()) {
        ({ steps, end } = await driveTo(page, steps, Math.round(inputs.length * share)));
        if (end.phase !== 'driving' && end.phase !== 'watching') break;
        await wait(page, SETTLE);
        await take(`${pass}-moment-${which + 1}`, `part ${pass}: ${tells(end, null)}`);
      }
      if (end!.phase !== 'rolled') end = await drivePass(page, inputs.length - steps + 20 * SECOND, async () => {});
      if (end!.phase === 'rolled') {
        await settled(page);
        continue;
      }
      if (end!.phase !== 'done') {
        album.failures.push(`${id} ${pass} ${lang}: the recorded drive ended "${end!.phase}", so later parts have no pictures`);
        await page.context().close();
        return;
      }
      await take(`${pass}-end`, `part ${pass}: ${tells(end!, null)}`);
      await carryOn(page);
      if (at < drives[id]!.length - 1) await settled(page);
    }
    await page.locator('.screen-results').waitFor();
    await wait(page, 1800);
    await album.take(page, group, `${id}-90-results`, lang, 'the results of a careful drive', how);
    await page.context().close();
  }];
}

function cardJob(kit: Kit, album: Album, drives: Drives, id: string, lang: Lang): Job {
  return [`${id} mistake ${lang}`, async () => {
    const group = vehicleOf(id);
    const page = await open(kit, id, lang, PHONE);
    await kit.openLevel(page, id);
    const early = drives[`early/${id}`]?.[0];
    const did = early ? 'turning early' : 'accelerator held down';
    await setFeed(page, early?.map((input) => ({ ...input })) ?? 'flat');
    const end = await drivePass(page, 90 * SECOND, async () => {});
    if (end.phase === 'card') {
      await wait(page, 1600);
      await album.take(page, group, `${id}-card`, lang, 'the mistake card of the first part', `Level ${id}, ${did}`, [UPRIGHT]);
    } else album.failures.push(`${id} ${lang}: ${did} ended "${end.phase}", with no mistake card`);
    await page.context().close();
  }];
}

export function heavyJobs(kit: Kit, album: Album, drives: Drives, id: string): Job[] {
  const jobs = LANGS.map((lang) => levelJob(kit, album, drives, id, lang, PHONE));
  if (id.endsWith('.1')) jobs.push(levelJob(kit, album, drives, id, 'en', UPRIGHT));
  if (CARDS.includes(id)) jobs.push(...LANGS.map((lang) => cardJob(kit, album, drives, id, lang)));
  return jobs;
}
