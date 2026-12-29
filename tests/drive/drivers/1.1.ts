/**
 * Level 1.1: a scripted careful driver for every pass, and the fairness run of
 * one pass in one car. A script yields one input for each step. Path help off.
 */
import { describe, expect, test } from 'vitest';
import { pointOnPath } from '../../../src/sim/path.ts';
import type { DriveInput, Gearbox, LookTarget, SimEvent, VehicleId } from '../../../src/sim/types.ts';
import { frontReach } from '../../../src/sim/vehicle/shape.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { play, type Driver } from '../drivers.ts';
import { pedalsAndGears } from '../gears.ts';
import { loadLevel, sim } from '../scene.ts';

export const MOVE_OFF: LookTarget[] = ['insideMirror', 'rightMirror', 'rightShoulder'];
/** Past every pass end: keep driving until the pass stops the script. */
const END = 1000;

/** `t` is the lane position to steer for, at the distance along the path. */
export function hands(run: Sim, t: (u: number) => number) {
  const at = { x: 0, y: 0, z: 0, heading: 0 };
  const front = (): number => run.progress.u + frontReach(run.world.vehicle);

  /** Someone slower close ahead, not yet clear to the side. */
  const behindOne = (): boolean => {
    const { player, actors, vehicle } = run.world;
    return actors.some((a) => {
      const gap = a.s - player.s - frontReach(vehicle);
      return a.visible && gap > 0 && gap < 8 && Math.abs(a.t - player.t) < 1.4;
    });
  };

  function drive(wanted: number, part: Partial<DriveInput> = {}): DriveInput {
    const { player } = run.world;
    const kmh = behindOne() ? Math.min(wanted, 8) : wanted;
    pointOnPath(run.path, run.progress.u + 4, t(run.progress.u), at);
    const alpha = Math.atan2(at.x - player.x, player.z - at.z) - player.heading;
    const steer = Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(alpha), Math.cos(alpha))));
    return { ...pedalsAndGears(run, kmh / 3.6, false), steer, ...part };
  }

  return {
    drive,
    front,
    *wait(seconds: number, part: Partial<DriveInput> = {}): Generator<DriveInput> {
      for (let i = 0; i < seconds / DT; i++) yield drive(0, part);
    },
    *look(targets: LookTarget[], part: Partial<DriveInput> = {}): Generator<DriveInput> {
      for (const look of targets) {
        yield drive(0, { ...part, look });
        yield* this.wait(0.5, part);
      }
    },
    /** Stands until the road user has gone `ahead` metres past the player. */
    *letPass(id: string, ahead = 5, part: Partial<DriveInput> = {}): Generator<DriveInput> {
      const actor = () => run.world.actors.find((a) => a.id === id);
      while (actor() && actor()!.s < run.world.player.s + ahead) yield drive(0, part);
    },
    /** Comes to rest with the front bumper at station `mark`. */
    *stopAt(mark: number, kmh = 20): Generator<DriveInput> {
      for (let left = mark - front(); left > 0.3 || run.world.player.speed > 0.05; left = mark - front()) {
        yield drive(left > 0.3 ? Math.min(kmh, 3.6 * Math.sqrt(2 * 1.2 * left)) : 0);
      }
    },
    *onTo(u: number, kmh = 15): Generator<DriveInput> {
      while (run.progress.u < u) yield drive(kmh);
    },
  };
}

export function scripted(script: Generator<DriveInput>, idle: () => DriveInput): Driver {
  return () => script.next().value ?? idle();
}

/** Where each pass is steered. The van of `alone` ends at 18.5. */
export const LANE: Record<string, (u: number) => number> = {
  first: () => -1.2,
  weave: () => -1.2,
  steps: () => -1.7,
  go: () => -1.7,
  keep: () => -1.8,
  blind: () => -1.7,
  alone: (u) => (u < 19.5 ? -0.65 : -1.1),
};

export function careful11(run: Sim): Driver {
  const pass = run.world.config.pass;
  const h = hands(run, LANE[pass]);
  const held = { handbrake: true };
  /** Looks, signals, lets the rider by and looks once more. */
  function* ready(): Generator<DriveInput> {
    yield* h.look(['insideMirror', 'rightMirror'], held);
    yield h.drive(0, { ...held, indicator: 'right' });
    yield* h.letPass('rider', 6, held);
    yield* h.look(MOVE_OFF, held);
  }
  function* moveOff(): Generator<DriveInput> {
    yield* ready();
    yield* h.onTo(END);
  }
  const scripts: Record<string, () => Generator<DriveInput>> = {
    *first() {
      yield* h.look(MOVE_OFF);
      yield* h.stopAt(75);
      yield* h.wait(5);
      yield* h.onTo(END);
    },
    *weave() {
      yield* h.stopAt(130);
      yield* h.wait(2);
      yield* h.onTo(END);
    },
    steps: moveOff,
    go: moveOff,
    *keep() {
      yield* h.onTo(END);
    },
    *blind() {
      yield* h.wait(1);
      yield* h.look(['rightMirror', 'rightShoulder']);
      yield* h.letPass('rider');
      yield* h.onTo(END);
    },
    *alone() {
      yield* ready();
      yield* h.stopAt(160, 16);
      yield* h.wait(2);
      yield* h.onTo(END, 8);
    },
  };
  return scripted(scripts[pass](), () => h.drive(0));
}

export interface Drive {
  run: Sim;
  hints: string[];
  contacts: SimEvent[];
}

export function drive11(
  pass: string,
  variant: string,
  driver: (run: Sim) => Driver = careful11,
  vehicle: VehicleId = 'small',
  gearbox: Gearbox = 'auto',
): Drive {
  const run = sim({ levelId: '1.1', pass, variant, vehicle, gearbox, pathHelp: 'off' });
  const hints: string[] = [];
  const contacts: SimEvent[] = [];
  play(run, driver(run), 120, ({ world }) => {
    for (const e of world.events) {
      if (e.type === 'hint') hints.push(e.text);
      if (e.type === 'contact') contacts.push(e);
    }
  });
  return { run, hints, contacts };
}

export function fairness11(vehicle: VehicleId, passId: string): void {
  const pass = loadLevel('1.1').level.passes.find((p) => p.id === passId)!;
  const scenes = pass.variants.flatMap(({ id }) => (['auto', 'manual'] as const).map((gearbox) => ({ id, gearbox })));
  describe(`${vehicle} ${passId}`, () => {
    test.each(scenes)(
      'a careful driver finishes $id $gearbox without contact, mistake or repeated line',
      ({ id, gearbox }) => {
        const { run, hints, contacts } = drive11(passId, id, careful11, vehicle, gearbox);
        expect(contacts).toEqual([]);
        expect(run.world.mistakes).toEqual([]);
        expect(run.world.phase).toBe('done');
        expect(hints).toEqual([...new Set(hints)]);
        if (passId === 'alone') expect(run.world.habits).toEqual([true, true, true, true]);
      },
      30_000,
    );
  });
}
