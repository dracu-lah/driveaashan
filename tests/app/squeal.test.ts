import { expect, test } from 'vitest';
import { Cues } from '../../src/audio/cues.ts';
import { input, sim } from '../drive/scene.ts';

test('the tyres cry when hard braking is held, not at a stab of the pedal', () => {
  const run = sim();
  const cues = new Cues();
  run.world.player.speed = 12;
  const squeals = (brake: number, steps: number): boolean => {
    let heard = false;
    for (let i = 0; i < steps; i++) {
      run.step(input({ brake }));
      heard ||= cues.step(run.world).squeal;
    }
    return heard;
  };
  expect(squeals(1, 18)).toBe(false);
  expect(squeals(0, 1)).toBe(false);
  expect(squeals(1, 40)).toBe(true);
});

test('a braked vehicle settles once as it comes to rest', () => {
  const run = sim();
  const cues = new Cues();
  run.world.player.speed = 4;
  let settled = 0;
  for (let i = 0; i < 200; i++) {
    run.step(input({ brake: 0.6 }));
    settled += cues.step(run.world).shots.filter((shot) => shot.sound === 'brakeSettle').length;
  }
  expect(run.world.player.speed).toBe(0);
  expect(settled).toBe(1);
});
