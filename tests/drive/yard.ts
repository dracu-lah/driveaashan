/**
 * The careful driver on every variant of one pass of level 1.5 in one car. One
 * test file for each call, so that vitest runs them side by side.
 */
import { describe, expect, test } from 'vitest';
import type { SimEvent, VehicleId } from '../../src/sim/types.ts';
import { scenes, start, texts } from './drivers/1.5.ts';

export function carefulYard(vehicle: VehicleId, passId: string): void {
  describe(`the ${vehicle} car`, () => {
    test.each(scenes.filter((s) => s.pass === passId))(
      'a careful driver finishes $pass $variant without contact, rewind or note',
      ({ pass, variant }) => {
        const { run, driver } = start(pass, variant, vehicle);
        const contacts: SimEvent[] = [];
        const step = driver.proxy.step;
        driver.proxy.step = (part) => {
          step(part);
          contacts.push(...run.world.events.filter((e) => e.type === 'contact'));
        };
        driver.until(() => {
          const into = driver.park();
          driver.leave(into);
          driver.exit();
        });
        expect(contacts).toEqual([]);
        expect(texts(run)).toEqual([]);
        expect(run.world.phase).toBe('done');
        if (pass === 'B') expect(run.world.habits).toEqual([true, true, true]);
      },
      120_000,
    );
  });
}
