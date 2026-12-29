/** Going round a pothole is a mistake only while someone is in the lane it is taken into. */
import { expect, test } from 'vitest';
import type { VehicleId } from '../../src/sim/types.ts';
import { drivePass } from './busy.ts';
import { holeAhead } from './drivers/busy.ts';
import { pedals } from './gears.ts';
import { input } from './scene.ts';
import type { Driver } from './drivers.ts';
import { DT } from '../../src/sim/world.ts';

/** Slows, then moves right of the hole without minding who is there. */
function swerver(to = 0.3): Driver {
  let line = -0.75;
  return (run) => {
    const want = holeAhead(run, 14) ? to : -0.75;
    const steer = Math.max(-1, Math.min(1, (want - line) / (1.2 * DT)));
    line += steer * 1.2 * DT;
    return input({ ...pedals(run.world.player.speed, 10 / 3.6), steer });
  };
}

const swerved = (vehicle: VehicleId, pass: string, variant: string) =>
  drivePass(vehicle, pass, variant, swerver()).run.world.mistakes.some((m) => m.rule === 'swervedRoundPothole');

test.each(['small', 'larger', 'scooter', 'motorcycle', 'auto'] as const)('a swerve into a rider or a car gets the card, %s', (vehicle) => {
  for (const variant of ['kmh22', 'kmh25', 'kmh28']) expect(swerved(vehicle, 'pothole', variant), variant).toBe(true);
  for (const variant of ['kmh18', 'kmh22', 'kmh25']) expect(swerved(vehicle, 'floodedPothole', variant), variant).toBe(true);
});

test.each(['scooter', 'motorcycle'] as const)('a %s goes round inside its own lane with nothing noted', (vehicle) => {
  for (const variant of ['kmh22', 'kmh25', 'kmh28']) {
    const { run, events } = drivePass(vehicle, 'pothole', variant, swerver(-0.25));
    expect(events.filter((e) => e.type === 'contact'), variant).toEqual([]);
    expect(run.world.mistakes, variant).toEqual([]);
  }
});
