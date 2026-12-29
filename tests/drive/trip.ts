/** Every variant of one leg of level 1.6 in one car, for a test file of its own. */
import { describe, expect, test } from 'vitest';
import type { SimEvent, VehicleId } from '../../src/sim/types.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import { driveLeg, tripDriver } from './drivers/1.6.ts';
import { loadLevel, sim } from './scene.ts';

export const variantsOf = (leg: string): string[] =>
  loadLevel('1.6').level.passes.find((p) => p.id === leg)!.variants.map((v) => v.id);

export function legDrives(leg: string, vehicle: VehicleId): void {
  const variants = variantsOf(leg);
  const scenes = [
    ...variants.map((variant) => ({ variant, gearbox: 'auto' as const })),
    { variant: variants[0], gearbox: 'manual' as const },
  ];
  describe(`${leg} ${vehicle}`, () => {
    test.each(scenes)('$gearbox $variant: finishes with nothing noted', ({ variant, gearbox }) => {
      const run = sim({ levelId: '1.6', pass: leg, variant, vehicle, gearbox });
      const { events } = driveLeg(run, tripDriver(), VEHICLES[vehicle]);
      expect(events.filter((e: SimEvent) => e.type === 'contact' || e.type === 'hint')).toEqual([]);
      expect(run.world.mistakes).toEqual([]);
      expect(run.world.phase).toBe('done');
      expect(run.world.habits).not.toContain(false);
      expect(events.filter((e) => e.piece === 'join-1.6-P16' && e.s >= 110 && e.s <= 260 && (e.type === 'mistake' || e.type === 'action'))).toEqual([]);
    }, 60_000);
  });
}
