/** A scripted driver for the practice opening of bus.7 and lorry.6: it starts past it, backs in, and drives out again. */
import type { LookTarget, VehicleId } from '../../../src/sim/types.ts';
import { SHAPES } from '../../../src/sim/road/grounds.ts';
import { turning } from '../../../src/sim/road/turning.ts';
import { follow, park, path } from '../../sim/junction/route.ts';
import { start, type Run } from '../drivers/ground.ts';
import { input } from '../scene.ts';

const MIRRORS: LookTarget[] = ['leftMirror', 'rightMirror'];
type Spot = [s: number, t: number];
/** Radius of the two arcs that move it across the lane, m. */
const S_RADIUS = 14;

export function backOut(id: string, pass: string, vehicle: VehicleId, watch?: (world: Run['run']['world']) => void, began?: (run: Run['run']) => void): Run {
  const run = start(id, pass, vehicle);
  if (watch) {
    const step = run.run.step.bind(run.run);
    run.run.step = (given) => {
      step(given);
      watch(run.run.world);
    };
  }
  began?.(run.run);
  const { car, road, way, first } = run;
  const [bay, away] = run.run.ground!.places.map((p) => p.stand);
  const { r, aisle } = turning(car);
  const m = run.ref.m ?? SHAPES.garage.m;
  const side = car.width / 2 + m;
  const lane = aisle(2 * side) + m;
  const radius = r + 0.05;
  const centre = -Math.sqrt((radius - car.width / 2 - 0.2) ** 2 - (radius - side) ** 2);
  /** Ground `v` of a road `t`, and back: the vehicle starts `centre + radius` across. */
  const v = (t: number) => (t - first.t) * way + centre + radius;
  const t = (at: number) => first.t + way * (at - centre - radius);
  /** From the bay forward, then the arc that ends along the lane. */
  const out = path([bay.s, bay.t], 90 * way, [centre - v(bay.t)], [radius, -90 * way], [1]);
  const [across, line] = out.at(-1)!;
  /** An S from one lane position to another, then straight on to `s`. */
  const shift = (from: Spot, to: Spot): Spot[] => {
    const aside = to[1] - from[1];
    const angle = Math.acos(1 - Math.abs(aside) / (2 * S_RADIUS));
    const degrees = (angle * 180) / Math.PI;
    const turn = Math.sign(aside) * degrees;
    const rest = to[0] - from[0] - 2 * S_RADIUS * Math.sin(angle);
    return path(from, 0, [S_RADIUS, turn], [S_RADIUS, -turn], [rest]);
  };
  const leg = (gear: 'D' | 'R', points: Spot[], last = false) => {
    for (const look of MIRRORS) run.run.step(input({ brake: 0.6, look }));
    try {
      follow(run.run, road, car, { gear, points }, () => {});
    } catch (error) {
      if (run.run.world.phase === 'driving') throw error;
    }
    if (last) park(run.run);
    for (let i = 0; i < 120 && run.run.world.phase === 'driving'; i++) run.run.step(input({ brake: 0.6, handbrake: last }));
  };
  // No way forward first: R is the first thing chosen, as the level's line says.
  leg('R', [...out].reverse());
  leg('D', [...out, ...shift([across, line], [away.s, t(lane / 2)]).slice(1)], true);
  return run;
}
