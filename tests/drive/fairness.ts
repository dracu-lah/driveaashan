/**
 * Every variant of one pass of a level in one vehicle and gearbox. One test file
 * for each call, so that vitest runs them side by side.
 */
import { describe, expect, test } from 'vitest';
import { slopeOnPath } from '../../src/sim/path.ts';
import { fairGap } from '../../src/sim/traffic.ts';
import type { Gearbox, SimEvent, VehicleId } from '../../src/sim/types.ts';
import type { Sim } from '../../src/sim/world.ts';
import { careful, fast, hornTruster, random } from './drivers.ts';
import { loadLevel } from './scene.ts';
import { trace } from './trace.ts';

/** Seconds of random input, restarts after a rewind, then seconds for a careful driver to get out. */
const RANDOM_SECONDS = 40;
const RANDOM_RESTARTS = 3;
const RESCUE_SECONDS = 150;

function expectNumbers({ world }: Sim): void {
  const { x, z, heading, speed, rpm } = world.player;
  let sum = x + z + heading + speed + rpm + world.sight.distance + world.sight.vSafe;
  for (const actor of world.actors) sum += actor.x + actor.z + actor.speed;
  // One assertion for each step would cost more than the step.
  if (!Number.isFinite(sum)) expect.fail(`invalid number at ${world.time} s`);
}

export function fairness(levelId: string, vehicle: VehicleId, gearbox: Gearbox, passId: string): void {
  const { level } = loadLevel(levelId);
  const variants = level.passes
    .find((p) => p.id === passId)!
    .variants.map((v, i) => ({ levelId, vehicle, gearbox, pass: passId, variant: v.id, seed: i + 1 }));
  /** The allowance of the "too fast" rule. */
  const tooFast = level.rules.find((r) => r.type === 'tooFast');

  describe.each(variants)('$vehicle $gearbox $pass $variant', (scene) => {
    // A long drive: a busy computer must not turn it red.
    test('a careful driver finishes without contact or rewind, with room to stop', () => {
      const drive = trace({ ...scene, seed: 1 }, 'careful');
      const contacts: SimEvent[] = [];
      let least = Infinity;
      const { run } = drive;
      const { actors } = run.pass.variants.find((v) => v.id === scene.variant)!;
      drive.check(() => {
        drive.play(careful, 120, ({ world, path, progress }) => {
          for (const e of world.events) if (e.type === 'contact') contacts.push(e);
          if (!tooFast || !run.pass.bend || progress.u < progress.lineU - 5 || world.sight.exitVisible) return;
          for (const spec of actors) {
            const speed = spec.parkedAt || spec.type === 'walker' ? 0 : level.defaults.otherSpeedKmh / 3.6;
            const { delay, brake } = level.defaults.vSafe;
            const gap = fairGap(
              world.sight.distance,
              { speed: tooFast.factor * world.sight.vSafe, delay, brake },
              { speed, delay: level.defaults.otherDelay, brake: level.defaults.otherBrake },
              Math.atan(slopeOnPath(path, progress.u)),
            );
            least = Math.min(least, gap);
          }
        });
        expect(contacts).toEqual([]);
        expect(run.world.mistakes.filter((m) => m.result === 'rewind')).toEqual([]);
        expect(run.world.phase).toBe('done');
        expect(least).toBeGreaterThanOrEqual(level.defaults.vSafe.gap);
      });
    }, 30_000);

    test.runIf(tooFast).each([
      { name: 'fast', driver: fast, text: tooFast?.text },
      { name: 'horn-truster', driver: hornTruster, text: tooFast?.ifHorn },
    ])('a $name driver is rewound, also when nothing comes', ({ name, driver, text }) => {
      const drive = trace({ ...scene, seed: 1 }, name);
      drive.check(() => {
        const { world } = drive.play(driver);
        expect(world.phase).toBe('rewind');
        expect(world.mistakes.at(-1)).toMatchObject({ rule: 'tooFast', text });
      });
    });

    test('random input leaves no invalid number and no stuck state', () => {
      const drive = trace(scene, 'random');
      const driver = random(scene.seed);
      const { world } = drive.run;
      drive.check(() => {
        let steps = 0;
        const each = (run: Sim): void => {
          steps++;
          expectNumbers(run);
        };
        for (let restarts = 0; steps < RANDOM_SECONDS * 60; restarts++) {
          drive.play(driver, RANDOM_SECONDS - steps / 60, each);
          if (world.phase !== 'rewind' || restarts === RANDOM_RESTARTS) break;
          drive.restart();
        }
        if (world.phase === 'rewind') drive.restart();
        drive.play(careful, RESCUE_SECONDS, each);
        expect(world.phase, 'stuck').not.toBe('driving');
      });
    }, 30_000);
  });
}
