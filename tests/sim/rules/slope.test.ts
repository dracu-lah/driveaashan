/** Rolling back on a slope, measured both ways, and the bay that asks for reverse. */
import { describe, expect, test } from 'vitest';
import { inBay } from '../../../src/sim/bay.ts';
import { createMovement } from '../../../src/sim/parked.ts';
import type { PlayerState } from '../../../src/sim/types.ts';
import { makePlayer } from '../vehicle/drive.ts';
import { DT, fires, rule } from './context.ts';

const roll = (metres: number, selector: PlayerState['selector'], sign: number): number => {
  const movement = createMovement();
  const player = makePlayer();
  player.selector = selector;
  player.speed = sign * 0.3;
  for (let i = 0; i < Math.round(metres / (0.3 * DT)); i++) movement.step(player, DT);
  return movement.state.rolled;
};

describe('rolled back', () => {
  test.each([['D', -1], ['R', 1]] as const)('in %s, 0.11 m fires and 0.09 m does not', (selector, sign) => {
    expect(fires(rule('rolledBack', { distance: 0.1 }), { rolled: roll(0.11, selector, sign) })).not.toBeNull();
    expect(fires(rule('rolledBack', { distance: 0.1 }), { rolled: roll(0.09, selector, sign) })).toBeNull();
  });

  test('driving the chosen way is not rolling', () => {
    expect(roll(1, 'D', 1)).toBe(0);
    expect(roll(1, 'R', -1)).toBe(0);
  });
});

describe('a bay that asks for reverse', () => {
  const bay = { x: 0, z: 0, heading: 0, width: 3, length: 4.4 };
  const tyres = [[-0.7, -1], [0.7, -1], [-0.7, 1], [0.7, 1]] as const;

  test('takes one way round only', () => {
    expect(inBay(bay, 0, 0, Math.PI, tyres)).toBe(true);
    expect(inBay({ ...bay, oneWay: true }, 0, 0, Math.PI, tyres)).toBe(false);
    expect(inBay({ ...bay, oneWay: true }, 0, 0, 0, tyres)).toBe(true);
  });
});
