import { describe, expect, test } from 'vitest';
import { careful, fast, hornTruster } from './drivers.ts';
import { loadLevel } from './scene.ts';
import { trace } from './trace.ts';

/** The drivers' clutch and gears, on one variant of each pass. */
describe.each(loadLevel('1.4').level.passes)('manual, pass $id', ({ id, variants }) => {
  const scene = { pass: id, variant: variants[0].id, gearbox: 'manual' as const };

  test('a careful driver finishes without rewind or stall', () => {
    const drive = trace(scene, 'careful');
    drive.check(() => {
      let stalls = 0;
      const { world } = drive.play(careful, 150, (run) => {
        for (const e of run.world.events) if (e.type === 'stall') stalls++;
      });
      expect(world.mistakes.filter((m) => m.result === 'rewind')).toEqual([]);
      expect(world.phase).toBe('done');
      expect(stalls).toBe(0);
    });
  });

  test.each([
    { name: 'fast', driver: fast },
    { name: 'horn-truster', driver: hornTruster },
  ])('a $name driver is rewound', ({ name, driver }) => {
    const drive = trace(scene, name);
    drive.check(() => expect(drive.play(driver).world.mistakes.at(-1)?.rule).toBe('tooFast'));
  });
});
