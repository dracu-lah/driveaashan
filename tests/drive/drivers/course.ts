/**
 * A careful scripted driver for the kerbside gap of park.7 and the zig-zag of
 * park.8, with either gearbox. It works in the ground's own frame (`u` ahead,
 * `v` right) and takes the line from what the game built for its car.
 */
import type { DriveInput, LookTarget } from '../../../src/sim/types.ts';
import { turning } from '../../../src/sim/road/turning.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { follow, park, path, type Leg } from '../../sim/junction/route.ts';
import { input } from '../scene.ts';
import type { Run } from './ground.ts';

const BEHIND: LookTarget[] = ['leftMirror', 'rightMirror', 'leftShoulder', 'rightShoulder', 'rear'];
type Spot = [s: number, t: number];
/** Where the clutch takes, and how fast the pedal comes up, per second. */
const BITE = 0.8;
const LIFT = 0.5;
/** How far to each side the rear axle goes, as a share of the lane's own bends. */
const SWING = 0.75;

/** The same feet and hands on a car with a clutch: first or reverse, clutch down to stop. */
function withClutch(run: Sim): Sim {
  return {
    world: run.world,
    step(drive: DriveInput) {
      const { player, config } = run.world;
      if (config.gearbox !== 'manual') return run.step(drive);
      const wanted = drive.gear === 'R' || (drive.gear === null && player.gear < 0) ? -1 : 1;
      const change = player.gear === wanted ? null : wanted;
      const stop = change !== null || player.stalled || drive.brake > 0;
      const clutch = stop ? 1 : Math.max(0, Math.min(BITE, player.clutch) - LIFT * DT);
      run.step({ ...drive, gear: change, clutch, throttle: stop ? 0 : Math.max(0.3, drive.throttle) });
    },
  } as Sim;
}

function leg(r: Run, gear: Leg['gear'], points: Spot[], last = false): void {
  if (gear === 'R') for (const target of BEHIND) r.run.step(input({ brake: 0.6, clutch: 1, look: target }));
  try {
    follow(withClutch(r.run), r.road, r.car, { gear, points }, () => {});
  } catch (error) {
    if (r.run.world.phase === 'driving') throw error;
  }
  if (last) park(r.run);
  for (let i = 0; i < 90 && r.run.world.phase === 'driving'; i++) r.run.step(input({ brake: 0.6, clutch: 1, handbrake: last }));
}

/** Past the gap close to the other posts, then back in along two curves. */
export function driveParallel(r: Run): void {
  const { s, t } = r.first;
  const stand = r.run.ground!.places[0].stand;
  const radius = turning(r.car).r + 0.3;
  const shift = Math.abs(stand.t - t);
  const degrees = (Math.acos(1 - shift / (2 * radius)) * 180) / Math.PI;
  const side = Math.sign(stand.t - t) * r.way;
  // Back to a little short of the middle, then forward to it.
  const deep = stand.s - 0.3;
  // Drawn forwards from there and followed the other way.
  const out = path([deep, stand.t], 0, [0.05], [radius, -side * degrees * r.way], [radius, side * degrees * r.way]);
  const [from] = out.at(-1)!;
  leg(r, 'D', path([s, t], 0, [from - s]));
  leg(r, 'R', [...out].reverse());
  leg(r, 'D', path([deep, stand.t], 0, [stand.s - deep]), true);
}

/** Down the middle of the zig-zag to the far frame, and with `back` home again. */
export function driveZigzag(r: Run, back = true): void {
  const [far, home] = r.run.ground!.places.map((p) => p.stand);
  const { s, t } = r.first;
  const { lines } = r.run.ground!.layout;
  const [left, right] = lines.map((line) => line.points as Spot[]);
  // The posts' two lines give the middle of the lane between them.
  const middle = left!.map(([ls, lt], i): Spot => [(ls + right![i]![0]) / 2, t + ((lt + right![i]![1]) / 2 - t) * SWING]);
  const points: Spot[] = [[s, t]];
  for (const [to, across] of [...middle.filter(([at]) => at > s + 0.5 && at < far.s - 0.5), [far.s, far.t] as Spot]) {
    const [fromS, fromT] = points.at(-1)!;
    const steps = Math.ceil(Math.hypot(to - fromS, across - fromT) / 0.1);
    for (let i = 1; i <= steps; i++) points.push([fromS + ((to - fromS) * i) / steps, fromT + ((across - fromT) * i) / steps]);
  }
  leg(r, 'D', points, !back);
  if (back) leg(r, 'R', points.filter(([at]) => at >= home.s).reverse(), true);
}
