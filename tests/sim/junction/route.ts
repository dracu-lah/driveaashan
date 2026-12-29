/** A scripted driver for the yard of roads/yard.json, in P11's `s` and `t`. */
import { lanePoint } from '../../../src/sim/road/lane.ts';
import type { DriveInput, Road, Selector, Vehicle } from '../../../src/sim/types.ts';
import { maxSteer } from '../../../src/sim/vehicle/steering.ts';
import type { Sim } from '../../../src/sim/world.ts';

type Spot = [s: number, t: number];

/** Metres ahead on the line that are aimed for. */
const LOOK = 1.3;

export interface Leg {
  gear: Selector;
  points: Spot[];
}

/** A turtle in `s`, `t`: `[length]` runs straight, `[radius, degrees]` turns, positive to the right. */
export function path(from: Spot, heading: number, ...moves: ([number] | [number, number])[]): Spot[] {
  const points: Spot[] = [from];
  let [s, t] = from;
  let h = (heading * Math.PI) / 180;
  for (const [size, degrees] of moves) {
    const turn = ((degrees ?? 0) * Math.PI) / 180;
    const length = degrees === undefined ? size : size * Math.abs(turn);
    const steps = Math.ceil(length / 0.1);
    for (let i = 0; i < steps; i++) {
      h += turn / steps / 2;
      s += (Math.cos(h) * length) / steps;
      t += (Math.sin(h) * length) / steps;
      h += turn / steps / 2;
      points.push([s, t]);
    }
  }
  return points;
}

const input = (part: Partial<DriveInput>): DriveInput => ({
  steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, look: null,
  horn: false, indicator: null, holdSpeed: false, door: null, ...part,
});

/** Follows the leg by pure pursuit on the rear axle, stops at its end, and calls `each` every step. */
export function follow(run: Sim, road: Road, car: Vehicle, leg: Leg, each: () => void): void {
  const world = run.world;
  const points = leg.points.map(([s, t]) => lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 }));
  const way = leg.gear === 'R' ? -1 : 1;
  let next = 0;
  for (let i = 0; i < 6000; i++) {
    const { x, z, heading, speed, selector } = world.player;
    const distance = (j: number) => Math.hypot(points[j].x - x, points[j].z - z);
    while (next < points.length - 1 && distance(next + 1) <= distance(next)) next++;
    const end = points[points.length - 1];
    const before = points[points.length - 4];
    const along = Math.hypot(end.x - before.x, end.z - before.z);
    const left = ((end.x - x) * (end.x - before.x) + (end.z - z) * (end.z - before.z)) / along;
    if (next > points.length - 40 && left < 0.04 && Math.abs(speed) < 0.02) return;
    let aim = next;
    while (aim < points.length - 1 && distance(aim) < LOOK) aim++;
    let { x: ax, z: az } = points[aim];
    // Past the end of the line it carries straight on, so the last metre is not steered sharply.
    const short = LOOK - distance(aim);
    if (short > 0) {
      ax += (short * (end.x - before.x)) / along;
      az += (short * (end.z - before.z)) / along;
    }
    const alpha = Math.atan2(ax - x, z - az) - heading - (way < 0 ? Math.PI : 0);
    const delta = way * Math.atan((2 * car.wheelbase * Math.sin(alpha)) / Math.hypot(ax - x, az - z));
    const steer = Math.sign(delta) * Math.min(1, Math.abs(delta) / maxSteer(car, speed)) ** (2 / 3);
    const want = next > points.length - 40 && left < 0.04 ? 0 : Math.min(1.3, Math.sqrt(Math.max(0, 2 * 0.8 * left)) + 0.05);
    const over = Math.abs(speed) - want;
    const pedals = want === 0 ? { brake: 0.6 } : over > 0 ? { brake: Math.min(1, over) } : { throttle: Math.min(0.4, -over) };
    run.step(input({ steer, ...pedals, gear: selector === leg.gear ? null : leg.gear }));
    each();
  }
  throw new Error(`Leg not finished: ${next} of ${points.length}`);
}

export function park(run: Sim): void {
  for (let i = 0; i < 30; i++) run.step(input({ brake: 0.6, handbrake: true }));
}
