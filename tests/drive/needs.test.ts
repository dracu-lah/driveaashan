/** A part says why it starts again, and the results screen is not paused over. */
import { expect, test } from 'vitest';
import { demoKey, loadDemos, replay } from '../../src/app/demos.ts';
import { createSession } from '../../src/app/levelSession.ts';
import { stuck } from '../../src/app/stuck.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import { DT } from '../../src/sim/world.ts';
import { carelessly } from './careless/driver.ts';
import { input, loadLevel, sim } from './scene.ts';

test.each([
  ['auto.1', 'A', 'stop.past_box'],
  ['auto.6', 'A', 'stop.left_waiting'],
  ['1.3', 'B', 'drive.past_end'],
])('%s %s held on Go says %s', (id, pass, why) => {
  expect(carelessly(id, pass)).toMatchObject({ finished: false, why });
});

test('the results screen is not covered by a pause', async () => {
  const { level, roads } = loadLevel('2w.3');
  const demos = await loadDemos(level.id);
  const vehicle = level.defaults.vehicle;
  const next = replay(demos[demoKey(level.id, 'A', level.passes[0]!.variants[0]!.id, vehicle)]!.frames);
  let paused = 0;
  const session = createSession({
    scenes: [{ level, pass: 'A', variants: [level.passes[0]!.variants[0]!.id] }],
    roads,
    recorder: createRecorder(),
    input: { read: () => next() ?? input(), reset: () => {}, release: () => {} },
    stage: { load: () => {}, draw: () => {} },
    screens: {
      hud: { update: () => {}, look: () => {}, reset: () => {} },
      showRewind: () => {},
      showReplay: () => {},
      showResults: () => {},
      showStop: () => {},
      showPause: () => paused++,
      close: () => {},
    },
  });
  for (let i = 0; i < 150 / DT && session.phase !== 'done'; i++) session.step();
  session.on({ type: 'offer', offer: 'carryOn' });
  session.pause();
  expect({ phase: session.phase, paused }).toEqual({ phase: 'results', paused: 0 });
});

test('Go with the handbrake on, or in neutral, is answered', () => {
  const { player } = sim().world;
  expect(stuck({ ...player, speed: 0, handbrake: true }, 'auto', 1)?.line).toBe('drive.handbrake_on');
  expect(stuck({ ...player, speed: 0, handbrake: false, gear: 0 }, 'manual', 1)?.line).toBe('drive.in_neutral');
  expect(stuck({ ...player, speed: 0, handbrake: false, selector: 'D' }, 'auto', 1)).toBeNull();
});
