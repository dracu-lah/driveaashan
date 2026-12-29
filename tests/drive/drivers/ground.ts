/**
 * A careful scripted driver for the practice grounds of park.5 and park.6. It
 * works in the ground's own frame (`u` ahead, `v` right) and reads the sizes
 * from the places the game built for its car.
 */
import type { Gearbox, LookTarget, VehicleId } from '../../../src/sim/types.ts';
import { turning } from '../../../src/sim/road/turning.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { frontReach } from '../../../src/sim/vehicle/shape.ts';
import { follow, park, path } from '../../sim/junction/route.ts';
import { input, loadLevel, sim } from '../scene.ts';

const BEHIND: LookTarget[] = ['leftMirror', 'rightMirror', 'leftShoulder', 'rightShoulder'];
type Spot = [s: number, t: number];

export function start(id: string, pass: string, vehicle: VehicleId, gearbox: Gearbox = 'auto') {
  const { level, roads } = loadLevel(id);
  const spec = level.passes.find((p) => p.id === pass)!;
  const run = sim({ levelId: id, pass, variant: spec.variants[0].id, vehicle, gearbox, pathHelp: 'off' });
  const ref = spec.ground!;
  const car = VEHICLES[vehicle];
  const way = ref.mirror ? -1 : 1;
  const first = run.ground!.start;
  /** The road `t` of the ground's `v` 0, from where the car stands. */
  const zero = (v: number) => first.t - way * v;
  return { run, car, road: roads.P02, ref, way, first, zero };
}

export type Run = ReturnType<typeof start>;

export const outcome = (r: Run) => ({
  phase: r.run.world.phase,
  texts: r.run.world.mistakes.map((m) => m.text),
  reached: r.run.reached,
});

const look = (r: Run) => {
  for (const target of BEHIND) r.run.step(input({ brake: 0.6, look: target }));
};

/** Drives one leg, then stands long enough for the place to count. */
function leg(r: Run, gear: 'D' | 'R', points: Spot[], last = false): void {
  if (gear === 'R') look(r);
  try {
    follow(r.run, r.road, r.car, { gear, points }, () => {});
  } catch (error) {
    if (r.run.world.phase === 'driving') throw error;
  }
  if (last) park(r.run);
  for (let i = 0; i < 90 && r.run.world.phase === 'driving'; i++) r.run.step(input({ brake: 0.6, handbrake: last }));
}

/**
 * The H: up one lane, back through the bar, up the other and back again.
 * `spare` widens the bar's turns over full lock.
 */
export function driveH(r: Run, spare = 0.15, legs = 4): void {
  const size = turning(r.car);
  const radius = size.r + spare;
  const half = (2 * size.r + 1) / 2;
  const reach = r.car.length + size.r + 1;
  const [bottom, top] = [-reach + r.car.rearOverhang + 0.4, reach - frontReach(r.car) - 0.4];
  const centre = r.first.t + r.way * half;
  const at = (u: number, v: number): Spot => [r.ref.s + u, centre + r.way * v];
  const up = (v: number) => path(at(bottom, v), 0, [top - bottom]);
  /** Backwards from the top of lane `v` to the bottom of the other one. */
  const back = (v: 1 | -1) => {
    const turn = 90 * v * r.way;
    const across = 2 * half - 2 * radius;
    return path(at(top, v * half), 180, [top - radius], [radius, turn], [across], [radius, -turn], [-radius - bottom]);
  };
  const plan: [('D' | 'R'), Spot[]][] = [['D', up(-half)], ['R', back(-1)], ['D', up(half)], ['R', back(1)]];
  plan.slice(0, legs).forEach(([gear, points], i) => leg(r, gear, points, i === 3));
}

/** The gate: an S onto its middle line, through, and straight back. */
export function driveGate(r: Run, offset = 0): void {
  const [through, home] = r.run.ground!.places.map((p) => p.stand);
  const { s, t } = r.first;
  const line = through.t + offset;
  const shift = line - t;
  const radius = 7;
  const angle = Math.acos(1 - Math.abs(shift) / (2 * radius));
  const degrees = (angle * 180) / Math.PI;
  const side = Math.sign(shift);
  const used = 2 * radius * Math.sin(angle);
  leg(r, 'D', path([s, t], 0, [radius, side * degrees], [radius, -side * degrees], [through.s - s - used]));
  leg(r, 'R', path([through.s, line], 180, [through.s - home.s]), true);
}
