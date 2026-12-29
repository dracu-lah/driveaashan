import { expect, test } from 'vitest';
import { nextRandom, seedRng } from '../../../src/sim/rng.ts';
import { makeInput, makePlayer, road, step } from './drive.ts';

function run(seed: number) {
  const world = { rng: 0 };
  seedRng(world, seed);
  const player = makePlayer();
  const input = makeInput();
  for (let i = 0; i < 3600; i++) {
    if (i % 30 === 0) {
      input.steer = nextRandom(world) * 2 - 1;
      input.throttle = nextRandom(world);
      input.brake = nextRandom(world) < 0.2 ? nextRandom(world) : 0;
    }
    step(player, input, road(0.05));
  }
  return { player, rng: world.rng };
}

test('the same seed and inputs give an identical run', () => {
  expect(run(7)).toStrictEqual(run(7));
  expect(run(8)).not.toStrictEqual(run(7));
});

test('random numbers stay in [0, 1)', () => {
  const world = { rng: 0 };
  for (let i = 0; i < 10000; i++) {
    const value = nextRandom(world);
    expect(value >= 0 && value < 1).toBe(true);
  }
});
