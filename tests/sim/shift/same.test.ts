/**
 * Gears are only drawn and heard: the automatic moves exactly as it did before
 * them. The values were recorded from the code without a gearbox script; the
 * larger car's again after its figures were corrected.
 */
import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import type { CarId } from '../../../src/sim/types.ts';
import { CARS } from '../../../src/sim/vehicle/index.ts';
import { stepVehicle } from '../../../src/sim/vehicle/step.ts';
import { DT, makeInput, makePlayer } from '../vehicle/drive.ts';

const STEPS = 30 * 60;

function thirtySeconds(id: CarId, throttle: number) {
  const player = makePlayer();
  const input = makeInput({ throttle });
  const conditions = { slope: 0, limit: Infinity, brakeScale: 1, ayMax: 3, aim: null };
  const rows = new Float64Array(STEPS * 3);
  for (let i = 0; i < STEPS; i++) {
    stepVehicle(player, input, CARS[id], conditions, DT);
    rows.set([player.x, player.z, player.speed], i * 3);
  }
  return { z: player.z, speed: player.speed, hash: createHash('sha256').update(rows).digest('hex').slice(0, 16) };
}

test.each<[CarId, number, number, number, string]>([
  ['small', 0.3, -304.25018698706424, 17.76687117940535, 'e460f79ac8e5785e'],
  ['small', 0.6, -520.7931904027452, 26.748044882167445, '7b33e1368bd27370'],
  ['small', 1, -712.4152650543205, 34.484468767289584, 'e6f91d9d830c8194'],
  ['larger', 0.3, -295.52630241322964, 18.926366570505532, '96c7052f9305c017'],
  ['larger', 0.6, -566.3838857981445, 31.100416603929425, '6c22c7906e13ae20'],
  ['larger', 1, -806.3675379324848, 40.64025553687122, 'c669459ce3fed0f8'],
])('%s at %f', (id, throttle, z, speed, hash) => {
  expect(thirtySeconds(id, throttle)).toEqual({ z, speed, hash });
});
