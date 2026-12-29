/** Pictures of the driving controls. */
import { PHONE, sizeName, UPRIGHT, type Lang, type Size, type Album } from './album.ts';
import { SECOND, type Job, type Kit } from './kit.ts';
import { advance, hold, release, setFeed, wait } from './page.ts';

/** The driving controls in each arrangement, with fingers on them and mirrors open. */
export function controlJob(kit: Kit, album: Album, lang: Lang, size: Size): Job {
  const { visit, openLevel } = kit;
  const KINDS: [name: string, settings: Record<string, unknown>, shows: string][] = [
    ['automatic', {}, 'automatic car'],
    ['manual', { gearbox: 'manual', gearCoach: 'always' }, 'manual car with the gear coach'],
    ['left-handed', { leftHanded: true }, 'left-handed layout'],
    ['larger', { largerControls: true }, 'larger controls'],
    ['strong-contrast', { strongContrast: true }, 'stronger contrast'],
    ['scooter', { vehicle: 'scooter', splitBrakes: true }, 'scooter with a pad for each brake'],
    ['motorcycle', { vehicle: 'motorcycle', gearbox: 'manual' }, 'motorcycle with clutch and gears'],
  ];
  return [`controls ${lang} ${sizeName(size)}`, async () => {
    for (const [kind, settings, shows] of KINDS) {
      const page = await visit({ lang, size, opened: true, stars: { '1.1': 1 }, settings, query: '&variant=0' });
      const how = `Settings, ${shows}, then a drive`;
      const take = (what: string, says: string) => album.take(page, 'controls', `${kind}-${what}`, lang, `${shows}: ${says}`, how, size === PHONE && kind !== 'strong-contrast' ? [UPRIGHT] : []);
      await openLevel(page, settings.vehicle ? '2w.1' : '1.2');
      await take('1-still', 'before the first touch');
      await setFeed(page, 'flat');
      await advance(page, 3 * SECOND);
      await release(page);
      await page.locator('.control-leftMirror').click({ timeout: 3000 }).catch(() => album.failures.push(`${kind} ${lang}: the left mirror cannot be pressed`));
      await wait(page, 450);
      await hold(page);
      await wait(page, 500);
      await take('2-mirror', 'driving, left mirror open');
      await release(page);
      await page.evaluate(() => (window as any).session.on({ type: 'view' }));
      await wait(page, 900);
      await hold(page);
      await wait(page, 500);
      await take('3-seat-view', "driving, seen from the driver's seat");
      await page.context().close();
    }
  }];
}
