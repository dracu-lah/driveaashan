/** town.8: never overtaking is a full drive, and passing where it is wrong is caught. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import type { VehicleId } from '../../../src/sim/types.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { overtaker } from '../drivers/town.8.ts';
import { play, type Driver } from '../drivers.ts';
import { input, loadLevel, sim } from '../scene.ts';

const { level } = loadLevel('town.8');
const scenes = level.passes.flatMap((p) => p.variants.map((v) => [p.id, v.id] as const));
const run = (pass: string, variant: string, vehicle: VehicleId = 'small'): Sim => sim({ levelId: 'town.8', pass, variant, vehicle });
const go: Driver = () => input({ throttle: 1 });

function drive(scene: Sim, driver: Driver) {
  let stoodFor = 0;
  let longest = 0;
  let nearest = Infinity;
  play(scene, driver, 150, ({ world }) => {
    stoodFor = Math.abs(world.player.speed) < 0.1 ? stoodFor + DT : 0;
    longest = Math.max(longest, stoodFor);
    const [cart, other] = ['cart', 'behind'].map((id) => world.actors.find((a) => a.id === id));
    if (cart && other) nearest = Math.min(nearest, Math.hypot(cart.x - other.x, cart.z - other.z));
  });
  const { phase, mistakes, rewinds, habits } = scene.world;
  return { phase, texts: mistakes.map((m) => m.text), rewinds, habits, longest, nearest };
}

describe.each(['small', 'larger'] as const)('%s car', (vehicle) => {
  test.each(scenes)('pass %s, %s: following to the end is clean', (pass, variant) => {
    const { phase, texts, longest, nearest } = drive(run(pass, variant, vehicle), careful);
    expect({ phase, texts }).toEqual({ phase: 'done', texts: [] });
    expect(longest).toBeLessThan(40);
    expect(nearest).toBeGreaterThan(1.3);
  });

  test.each(scenes)('pass %s, %s: holding Go does not finish', (pass, variant) => {
    expect(drive(run(pass, variant, vehicle), go).phase).toBe('rewind');
  });

  test('a pass with both looks on the clear straight is clean', () => {
    const { phase, texts } = drive(run('B', 'clear', vehicle), overtaker(188, 25, ['rightMirror', 'rightShoulder']));
    expect({ phase, texts }).toEqual({ phase: 'done', texts: [] });
  });
});

test('following all the way earns three stars', () => {
  const runs: PassResult[] = level.passes.map((p) => {
    const { habits, rewinds, phase } = drive(run(p.id, p.variants[0]!.id), careful);
    return { pass: p.id, finished: phase === 'done', rewinds, habits, assisted: false };
  });
  expect(judgeStars(level, runs)).toBe(3);
});

describe('caught', () => {
  test.each([
    [47, 12, 'town.solid_pass'],
    [75, 25, 'town.bend_pass'],
    [121, 25, 'town.zebra_pass8'],
  ])('passing from %d', (from, kmh, text) => {
    expect(drive(run('A', 'cart'), overtaker(from, kmh, ['rightMirror', 'rightShoulder']))).toMatchObject({ phase: 'rewind', texts: [text] });
  });

  test('pulling out with no look', () => {
    expect(drive(run('B', 'clear'), overtaker(188)).texts).toEqual(['town.pull_mirror', 'town.pull_shoulder']);
  });

  test('pulling out and coming back with no signal', () => {
    const { texts } = drive(run('B', 'clear'), overtaker(188, 25, ['rightMirror', 'rightShoulder'], false));
    expect(texts).toEqual(['town.pull_signal', 'town.back_signal']);
  });

  // Just wide enough to clear the cart, the tyres hardly over the line.
  test.each([-0.6, -0.45, -0.3, -0.15])('squeezing past on the solid line at %d', (out) => {
    for (const vehicle of ['small', 'scooter'] as const) {
      expect(drive(run('A', 'cart', vehicle), overtaker(47, 15, ['rightMirror', 'rightShoulder'], true, out)).phase, vehicle).toBe('rewind');
    }
  });

  test('pulling out into the car coming', () => {
    expect(drive(run('B', 'oncoming'), overtaker(207, 15, ['rightMirror', 'rightShoulder'])).texts).toContain('town.cannot_see');
  });
});

// Over in less time than a rule must hold, so it is judged as the pass itself (round 4 B1).
// Fast and close in, the two-wheeler may hit the cart first, which has a card of its own.
test.each([20, 30, 40])('a two-wheeler going past the cart at %d km/h is rewound', (kmh) => {
  for (const vehicle of ['scooter', 'motorcycle'] as const) {
    const cards = [0, 0.2, 0.4].map((out) => {
      const { phase, texts } = drive(run('A', 'cart', vehicle), overtaker(47, kmh, ['rightMirror', 'rightShoulder'], true, out));
      expect(phase, `${vehicle} ${out}`).toBe('rewind');
      return texts.find((t) => t === 'town.solid_pass' || t === 'town.bend_pass' || t === 'town.cart_contact');
    });
    expect(cards, vehicle).not.toContain(undefined);
    if (vehicle === 'scooter') expect(cards.some((t) => t !== 'town.cart_contact'), vehicle).toBe(true);
  }
});
