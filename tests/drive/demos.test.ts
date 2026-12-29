/** "Watch me once", played by the game itself for every pass, variant and vehicle of every level. */
import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { createSession, type RewindCard } from '../../src/app/levelSession.ts';
import { demoKey, leftTheRoad, loadDemos, replay } from '../../src/app/demos.ts';
import { createBusyDrive } from '../../src/app/busy.ts';
import { judgeStars } from '../../src/sim/stars.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import type { Sim } from '../../src/sim/world.ts';
import type { VehicleId } from '../../src/sim/types.ts';
import { input, loadLevel, sim } from '../drive/scene.ts';

/** The clutch and hill practice has no mistake card, so it offers nothing to watch. */
const ids = readdirSync(new URL('../../content/levels/', import.meta.url))
  .map((file) => file.replace('.json', ''))
  .filter((id) => !/^(clutch-|drill)/.test(id));

/** Watches the recorded drive of one scene and says how it went. */
async function watched(id: string, pass: string, variant: string, vehicle: VehicleId) {
  const { level, roads } = loadLevel(id);
  const coach = id === 'busy' ? createBusyDrive({ level, roads }, 1, 1, pass).coach : undefined;
  const glovebox = {};
  let run!: Sim;
  let end = '';
  let speed = NaN;
  const mistakes: string[] = [];
  const cards: RewindCard[] = [];
  const session = createSession({
    scenes: [{ level, pass, variants: [variant] }],
    roads,
    vehicle,
    // The settings a player may have; the drive shown is the same with any.
    gearbox: () => 'manual',
    pathHelp: () => 'off',
    coach,
    cards: { store: () => ({ glovebox, seenCards: [] }) },
    recorder: createRecorder(),
    input: { read: () => input(), reset: () => {}, release: () => {} },
    stage: {
      load(next) {
        run = next;
        const step = run.step.bind(run);
        run.step = (drive) => {
          step(drive);
          end = run.world.phase;
          speed = run.world.player.speed;
          mistakes.push(...run.world.mistakes.map((m) => m.text));
        };
      },
      draw: () => {},
    },
    screens: {
      hud: { update: () => {}, look: () => {}, reset: () => {} },
      showRewind: (card) => cards.push(card),
      showReplay: () => {},
      showPause: () => {},
      showStop: () => {},
      showResults: () => {},
      close: () => {},
    },
  });
  await session.demosLoaded;
  session.watch();
  for (let i = 0; i < 300 * 60 && session.phase === 'watching'; i++) session.step();
  // The first drive is not driven to the end of its road: it stops at its box.
  const stood = id === 'warmup' && end === 'driving' && Math.abs(speed) < 0.05;
  return { phase: session.phase, end: stood ? 'stood' : end, mistakes, cards: cards.length, glovebox };
}

test.each(['scooter', 'motorcycle'] as const)('2w.1 on the %s: the drives shown earn the speed star', async (vehicle) => {
  const { level } = loadLevel('2w.1');
  const demos = await loadDemos('2w.1');
  const runs = level.passes.map((pass) => {
    const variant = pass.variants[0]!.id;
    const demo = demos[demoKey('2w.1', pass.id, variant, vehicle)]!;
    const run = sim({ levelId: '2w.1', pass: pass.id, variant, vehicle, pathHelp: demo.pathHelp });
    const next = replay(demo.frames);
    for (let drive = next(); drive; drive = next()) run.step(drive);
    const { phase, rewinds, habits } = run.world;
    return { pass: pass.id, finished: phase === 'done', rewinds, assisted: false, habits: [...habits] };
  });
  expect(judgeStars(level, runs)).toBe(3);
});

test('a drive that wanders off the road is told apart, so the replay ends there', () => {
  const run = sim({ levelId: 'busy', pass: 'lorry', variant: 'car20', pathHelp: 'off' });
  for (let i = 0; i < 60; i++) run.step(input({ throttle: 0.4 }));
  expect(leftTheRoad(run)).toBe(false);
  for (let i = 0; i < 600 && !leftTheRoad(run); i++) run.step(input({ throttle: 0.4, steer: 0.4 }));
  expect(leftTheRoad(run)).toBe(true);
});

describe.each(ids)('the drives of %s', { timeout: 300_000 }, (id) => {
  const { level } = loadLevel(id);
  const own = level.defaults.vehicle;
  const cars: VehicleId[] = id.startsWith('2w.') ? ['scooter', 'motorcycle'] : /^(auto|bus|lorry)\./.test(id) ? [own] : ['small', 'larger'];
  const end = id === 'warmup' ? 'stood' : 'done';

  const complete = /^(warmup|town\.1|1\.1|(auto|bus|lorry)\.\d)$/.test(id);

  test('are each shown to the end with no mistake', async () => {
    const demos = await loadDemos(id);
    const known = level.passes.flatMap((p) => p.variants.flatMap((v) => cars.map((car) => [p.id, v.id, car] as const)));
    for (const [pass, variant, car] of known) {
      const key = demoKey(id, pass, variant, car);
      if (!demos[key]) {
        expect(complete, `no drive for ${key}`).toBe(false);
        continue;
      }
      expect(await watched(id, pass, variant, car), key).toEqual({ phase: 'ready', end, mistakes: [], cards: 0, glovebox: {} });
    }
    // A recording for a pass or variant that is gone would never be offered.
    expect(Object.keys(demos).filter((key) => !known.some(([p, v, car]) => key === demoKey(id, p, v, car)))).toEqual([]);
  });
});
