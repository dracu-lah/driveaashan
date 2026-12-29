/**
 * A scripted driver for level 1.5: in from the road, into the pass's bay, back
 * out, stop at the edge and join. `habits` turns single good habits off.
 */
import type { DriveInput, Gearbox, LookTarget, Vehicle, VehicleId } from '../../../src/sim/types.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import type { Sim } from '../../../src/sim/world.ts';
import { findStation } from '../../../src/sim/road/lane.ts';
import { follow, path, type Leg } from '../../sim/junction/route.ts';
import { input, loadLevel, sim } from '../scene.ts';

export const AISLE = -11.5;
/** Where the turn into each pass's bay begins, and the way it turns: -1 left, 1 right. */
export const BAYS = { A: { from: 125.1, straight: 3.95, way: -1 }, B: { from: 129.6, straight: 2.7, way: 1 } } as const;
const ALL_ROUND: LookTarget[] = ['leftShoulder', 'rightShoulder'];

export interface Habits {
  look?: boolean;
  /** Waits for whoever is in the yard before reversing. */
  waitInYard?: boolean;
}

/** Thrown once the run stops taking input: rewound or done. */
class Over extends Error {}

export function yardDriver(run: Sim, car: Vehicle) {
  const world = run.world;
  const road = world.roads.P11;
  const queue: Partial<DriveInput>[] = [];
  const step = (part: DriveInput): void => {
    if (world.phase !== 'driving') throw new Over();
    run.step({ ...part, ...queue.shift() });
  };
  const proxy = { world, step } as Sim;
  const drive = (gear: Leg['gear'], points: [number, number][]) => follow(proxy, road, car, { gear, points }, () => {});
  const at = () => findStation(road, world.player.x, world.player.z, false, -1, { s: 0, t: 0, index: 0 });
  const actor = (id: string) => world.actors.find((a) => a.id === id);
  const look = (targets: LookTarget[]) => queue.push(...targets.map((target) => ({ look: target })));
  /** Stands on the brake until `done`, for at least one look to register. */
  const wait = (done: () => boolean, part: Partial<DriveInput> = {}) => {
    for (let i = 0; i < 30 * 60; i++) {
      if (i > 3 && !queue.length && done()) return;
      step(input({ brake: 0.6, ...part }));
    }
    throw new Error('Waited too long');
  };

  const bay = BAYS[world.config.pass as 'A' | 'B'];
  const approach = () => {
    const { s, t } = at();
    const to = path([s, t], 0, [108 - s], [7, -45], [7.5], [7, 45], [bay.from - 123.2]);
    return { to, into: path(to.at(-1)!, 0, [6, 45 * bay.way], [bay.straight]) };
  };

  return {
    proxy,
    drive,
    at,
    wait,
    queue,
    /** Runs `script`; a rewind or the end of the pass stops it. */
    until(script: () => void): void {
      try {
        script();
      } catch (error) {
        if (!(error instanceof Over)) throw error;
      }
    },
    /** From the road into the bay, handbrake on. */
    park(): [number, number][] {
      const { to, into } = approach();
      queue.push({ look: 'insideMirror' }, { indicator: 'left' });
      drive('D', [...to, ...into.slice(1)]);
      for (let i = 0; i < 30; i++) step(input({ brake: 0.6, handbrake: true }));
      return into;
    },
    leave(into: [number, number][], { look: looks = true, waitInYard = true }: Habits = {}): void {
      wait(() => true, { gear: 'R', handbrake: true });
      const here = at().s;
      wait(() => !waitInYard || !actor('yard') || actor('yard')!.s > here + 4, { handbrake: true });
      if (looks) {
        look(ALL_ROUND);
        wait(() => true, { handbrake: true });
      }
      drive('R', [...into].reverse().concat(path(into[0], 180, [1.5]).slice(1)));
    },
    exit(): void {
      const { s, t } = at();
      drive('D', path([s, t], 0, [150.2 - s], [6, 45], [2.66]));
      queue.push({ indicator: 'left' });
      const other = actor('road');
      wait(() => !other || other.s > at().s + 12);
      look(['rightShoulder', 'leftShoulder', 'rightShoulder']);
      wait(() => true);
      const here = at();
      drive('D', path([here.s, here.t], 45, [5.2], [7, -45], [30]));
    },
  };
}

export const { level } = loadLevel('1.5');
export const scenes = level.passes.flatMap((p) => p.variants.map((v) => ({ pass: p.id, variant: v.id })));

export function start(pass: string, variant: string, vehicle: VehicleId = 'small', gearbox: Gearbox = 'auto') {
  const run = sim({ levelId: '1.5', pass, variant, vehicle, gearbox, pathHelp: 'off' });
  return { run, driver: yardDriver(run, VEHICLES[vehicle]) };
}

export const texts = ({ world }: Sim) => world.mistakes.map((m) => m.text);
