import { describe, expect, test } from 'vitest';
import { CAST_LIST } from '../../src/render/cast/index.ts';
import { BUSY_SCENES, planDrive, type SceneKind } from '../../src/sim/busy.ts';
import { drivePass } from '../drive/busy.ts';
import { careless } from '../drive/drivers/busy.ts';
import { pedals } from '../drive/gears.ts';
import { input, loadLevel } from '../drive/scene.ts';

const { passes } = loadLevel('busy').level;
const hard = (id: string): boolean => id.includes('+') || BUSY_SCENES[id as SceneKind].hard;
const drives = (drive: number) => Array.from({ length: 500 }, (_, seed) => planDrive(seed, passes, drive));

describe('a busy drive', () => {
  test.each([1, 2, 3, 6])('drive %i: 6 to 10 scenes, never two hard in a row, the last one calm', (number) => {
    for (const legs of drives(number)) {
      expect(legs.length).toBeGreaterThanOrEqual(6);
      expect(legs.length).toBeLessThanOrEqual(10);
      legs.forEach((leg, i) => {
        expect(passes.find((p) => p.id === leg.pass)!.variants.map((v) => v.id)).toContain(leg.variant);
        if (i) expect(hard(leg.pass) && hard(legs[i - 1].pass)).toBe(false);
      });
      expect(hard(legs.at(-1)!.pass)).toBe(false);
      expect(passes.find((p) => p.id === legs.at(-1)!.pass)!.start.s).toBeGreaterThanOrEqual(310);
    }
  });

  test('two things at once only from the third drive, twice at most', () => {
    const pairs = (drive: number) => drives(drive).map((legs) => legs.filter((l) => l.pass.includes('+')).length);
    expect(Math.max(...pairs(1), ...pairs(2))).toBe(0);
    expect(new Set(pairs(3))).toEqual(new Set([1]));
    expect(Math.max(...pairs(9))).toBe(2);
  });

  test('every scene comes, and the same seed gives the same drive', () => {
    const seen = new Set(drives(1).flatMap((legs) => legs.map((l) => l.pass)));
    expect([...seen].sort()).toEqual(Object.keys(BUSY_SCENES).sort());
    expect(planDrive(7, passes)).toEqual(planDrive(7, passes));
  });

  test('a bus over the line that would hit: the instructor stops both, and says whose it was', () => {
    const { run, lesson } = drivePass('small', 'fastBus', 'kmh40', careless(1));
    expect(run.world.doubleStop).toMatchObject({ stage: 'stopped', fault: 'other', actor: 'bus' });
    expect(lesson).toBe('busy.stop.other');
  });

  test('after that stop the bus pulls aside and both drive on', () => {
    let stopped = false;
    const { run, events } = drivePass('small', 'fastBus', 'kmh40', (sim) => {
      stopped ||= sim.world.doubleStop.stage === 'stopped';
      // The learner waits five seconds, then drives.
      const waiting = stopped && sim.world.time < 40;
      return input(waiting ? { brake: 1 } : pedals(sim.world.player.speed, 20 / 3.6));
    });
    expect(events.filter((e) => e.type === 'contact')).toEqual([]);
    expect(run.world.phase).toBe('done');
  });
});

test('every cast model named for a road user exists', () => {
  const names = Object.values(BUSY_SCENES).flatMap((scene) => Object.values(scene.cast)).filter(Boolean);
  for (const name of names) expect(Object.keys(CAST_LIST)).toContain(name);
});
