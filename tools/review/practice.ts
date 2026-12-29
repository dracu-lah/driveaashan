/** Pictures of the drills and of a round of questions. */
import { PHONE, sizeName, UPRIGHT, type Lang, type Size, type Album } from './album.ts';
import { DRILLS, type Drives } from './drives.ts';
import { scrollThrough, SECOND, settled, slug, type Job, type Kit } from './kit.ts';
import { advance, release, setFeed, wait } from './page.ts';

export function drillJob(kit: Kit, album: Album, drives: Drives, lang: Lang, size: Size): Job {
  const { visit } = kit;
  return [`drills ${lang} ${sizeName(size)}`, async () => {
    const page = await visit({ lang, size, query: '&drill' });
    const how = 'Title, Clutch and hill practice';
    await album.take(page, 'practice', '0-list', lang, 'the list of drills', how, size === PHONE ? [UPRIGHT] : []);
    for (const [at, [level, passes]] of DRILLS.entries()) {
      await page.evaluate(() => (window as any).session.on({ type: 'leave' }));
      await page.locator('.screen-drills .row').nth(at).click();
      for (const [which, pass] of passes.entries()) {
        if (which) await page.locator('.hud-offer').click();
        await settled(page);
        const name = `${at + 1}-${level}-${pass}`;
        await album.take(page, 'practice', `${name}-1-start`, lang, 'the drill before the first touch', how, at === 0 && size === PHONE ? [UPRIGHT] : []);
        await setFeed(page, drives[level]![which]!.map((input) => ({ ...input })));
        let n = 1;
        for (let i = 0; i < 20; i++) {
          const m = await advance(page, 6 * SECOND);
          if (m.phase !== 'done' && !m.changed && i > 14) break;
          await wait(page, 500);
          if (m.phase === 'done' || (n < 5 && (m.changed || i === 0))) await album.take(page, 'practice', `${name}-${++n}-${m.phase === 'done' ? 'done' : slug(m.hint?.split('.').pop() ?? 'driving')}`, lang, m.phase === 'done' ? 'the drill is done' : `line \`${m.hint}\`, ${m.kmh} km/h`, how, m.phase === 'done' && at === 0 && size === PHONE ? [UPRIGHT] : []);
          if (m.phase === 'done') break;
        }
        await release(page);
      }
    }
    await page.context().close();
  }];
}

export function quizJob(kit: Kit, album: Album, lang: Lang, size: Size): Job {
  const { visit } = kit;
  return [`questions ${lang} ${sizeName(size)}`, async () => {
    const page = await visit({ lang, size, query: '&screen=quiz' });
    const how = 'Route map, More, Train with friends';
    const take = (name: string, shows: string) => album.take(page, 'questions', name, lang, shows, how);
    const next = page.locator('.screen-quiz .screen-actions .btn.primary');
    await take('1-setup', 'who plays and how many questions');
    await next.click();
    for (let at = 0; at < 5; at++) {
      for (let player = 0; player < 2; player++) {
        await wait(page, 400);
        if (at === 0) await take(`2-pass-to-player-${player + 1}`, 'the phone is handed over');
        await next.click();
        await wait(page, 500);
        if (player === 0 && at < 4) await take(`3-question-${at + 1}`, 'a question before an answer');
        await page.locator('.quiz-option').nth(player).click();
        if (at === 0 && player === 0) await take('4-chosen', 'an answer chosen');
        await next.click();
      }
      await wait(page, 700);
      if (at < 4) await take(`5-answer-${at + 1}`, 'both answers, the right one and why');
      if (at === 0) await scrollThrough(page, '.screen-quiz .screen-body', (part) => take(`5-answer-1-scrolled-${part}`, 'the answer, scrolled'));
      await next.click();
    }
    await wait(page, 700);
    await take('6-end', 'the end of the round');
    await scrollThrough(page, '.screen-quiz .screen-body', (part) => take(`6-end-scrolled-${part}`, 'the end of the round, scrolled'));
    await page.context().close();
  }];
}
