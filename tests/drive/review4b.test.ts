/** Review round 4, package B. */
import { expect, test } from 'vitest';
import { input, sim } from './scene.ts';

test('park.3: rolling back on the slope is told at once, then rewound', () => {
  // Up to the box, stopped on the brake, then clutch down and everything else let go.
  const run = sim({ levelId: 'park.3', pass: 'A', variant: 'alone', vehicle: 'small' });
  const { player } = run.world;
  run.step(input({ brake: 0.6, gear: 'D' }));
  for (let step = 0; step < 3600 && run.progress.u < 38; step++) run.step(input({ throttle: player.speed > 2.5 ? 0.15 : 0.6 }));
  for (let step = 0; step < 600 && player.speed > 0; step++) run.step(input({ brake: 1 }));
  run.world.config.gearbox = 'manual';
  for (let step = 0; step < 3600 && run.world.phase === 'driving'; step++) run.step(input({ gear: step === 0 ? 1 : null, clutch: 1 }));
  expect(run.world.phase).toBe('rewind');
  expect(run.world.mistakes.map((m) => [m.result, m.text])).toEqual([['mention', 'park.rolled'], ['rewind', 'park.rolled']]);
});

test.each([
  ['park.7', 'A', 'small', 'park.reverse_fast'],
  ['lorry.7', 'C', 'lorry', 'lorry.reverse_fast'],
] as const)('%s: reversing fast is rewound', (levelId, pass, vehicle, text) => {
  const run = sim({ levelId, pass, variant: 'clear', vehicle });
  for (let step = 0; step < 1200 && run.world.phase === 'driving'; step++) {
    run.step(input({ gear: step === 0 ? 'R' : null, throttle: 1, look: step === 1 ? 'leftMirror' : step === 2 ? 'rightMirror' : null }));
  }
  expect(run.world.mistakes.map((m) => m.text)).toContain(text);
});
