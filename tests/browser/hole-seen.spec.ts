/** A warning must not hide what it warns about: the hint bubble never covers a pothole from 40 m to 10 m. */
import { expect, test, type Page } from '@playwright/test';
import { lanePoint } from '../../src/sim/road/lane.ts';
import type { Road } from '../../src/sim/types.ts';

type Case = { width: number; height: number; lang: 'en' | 'ml'; size: 'normal' | 'large'; view: 'outside' | 'seat' };
const all: Case[] = [[640, 360], [360, 640]].flatMap(([width, height]) =>
  (['en', 'ml'] as const).flatMap((lang) =>
    (['normal', 'large'] as const).flatMap((size) =>
      (['outside', 'seat'] as const).map((view) => ({ width: width!, height: height!, lang, size, view })))));
/** `HOLE_ALL=1` measures every case; a plain run takes the two tightest. */
const cases = process.env.HOLE_ALL ? all : all.filter((c) => c.width === 640 && c.view === 'outside' && (c.lang === 'en') === (c.size === 'normal'));

async function open(page: Page, scene: string, c: Case): Promise<void> {
  await page.setViewportSize({ width: c.width, height: c.height });
  await page.goto(`/?busy&seed=1&test&scene=${scene}`);
  await page.getByRole('button', { name: c.lang === 'en' ? 'English' : 'മലയാളം' }).click();
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 60_000 });
  // As the setting does; a reload would lose the click the drive needs.
  await page.evaluate((size) => { document.querySelector<HTMLElement>('[data-text]')!.dataset.text = size; }, c.size);
  if (c.view === 'seat') await page.keyboard.press('KeyV');
}

test.use({ hasTouch: true });

for (const c of cases) {
  for (const [scene, s] of [['pothole', 400], ['floodedPothole', 250]] as const) {
    test(`${scene} ${c.width}x${c.height} ${c.lang} ${c.size} ${c.view}`, async ({ page }) => {
      test.setTimeout(120_000);
      await open(page, scene, c);
      const road = (await page.evaluate('window.session.run.world.roads.P02')) as Road;
      // The broken patch and the top of the branch stuck in it.
      const points = [0, 0.8, 1.6].flatMap((along) => [-1.7, -0.6].map((t) => {
        const at = lanePoint(road, s + along, t, false, { x: 0, z: 0, heading: 0 });
        return [at.x, 0.05, at.z];
      }));
      const middle = lanePoint(road, s + 0.6, -0.95, false, { x: 0, z: 0, heading: 0 });
      points.push([middle.x, 1.2, middle.z]);
      await page.keyboard.down('KeyW');
      const covered = await page.evaluate(([marks, hole]) => new Promise<string[]>((done) => {
        const { session, stage } = window as unknown as {
          session: { run: { world: { player: { s: number; y: number } } } };
          stage: { project(x: number, y: number, z: number): [number, number] };
        };
        const found: string[] = [];
        let seen = 0;
        const started = performance.now();
        const frame = (): void => {
          if (performance.now() - started > 60_000) return done([`stuck at s ${session.run.world.player.s.toFixed(0)}, measured ${seen}`]);
          const { player } = session.run.world;
          const ahead = hole - player.s;
          if (ahead < 10) return done(seen ? found : ['never measured']);
          const bubble = document.querySelector('.hud-hint:not([data-empty])')?.getBoundingClientRect();
          if (ahead <= 40) {
            seen++;
            for (const [x, y, z] of marks) {
              const [px, py] = stage.project(x!, player.y + y!, z!);
              if (bubble && px > bubble.left && px < bubble.right && py > bubble.top && py < bubble.bottom) {
                found.push(`${ahead.toFixed(0)} m: ${px.toFixed(0)},${py.toFixed(0)} under ${bubble.top.toFixed(0)}-${bubble.bottom.toFixed(0)}`);
                break;
              }
            }
          }
          requestAnimationFrame(frame);
        };
        frame();
      }), [points, s] as const);
      expect([covered.length, covered[0], covered.at(-1)]).toEqual([0, undefined, undefined]);
    });
  }
}
