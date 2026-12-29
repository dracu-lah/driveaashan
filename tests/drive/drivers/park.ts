/**
 * A scripted driver for the parking ground of roads/yard-bays.json, in P02's `s`
 * and `t`: backwards or forwards into the pass's bay, or up to its mark.
 */
import type { DriveInput, Gearbox, LookTarget, VehicleId } from '../../../src/sim/types.ts';
import { DT } from '../../../src/sim/world.ts';
import { USUAL_BITE } from '../../../src/sim/vehicle/clutch.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { follow, park, path } from '../../sim/junction/route.ts';
import { input, loadLevel, sim } from '../scene.ts';

const BEHIND: LookTarget[] = ['leftMirror', 'rightMirror', 'leftShoulder', 'rightShoulder'];
type Spot = [s: number, t: number];

export function start(id: string, pass: string, vehicle: VehicleId = 'small', gearbox: Gearbox = 'auto') {
  const { level, roads } = loadLevel(id);
  const spec = level.passes.find((p) => p.id === pass)!;
  const run = sim({ levelId: id, pass, variant: spec.variants[0].id, vehicle, gearbox, pathHelp: 'off' });
  return { run, spec, car: VEHICLES[vehicle], road: roads.P02 ?? roads.slope, gearbox };
}

export type Run = ReturnType<typeof start>;

const texts = ({ run }: Run) => run.world.mistakes.map((m) => m.text);
export const outcome = (r: Run) => ({ phase: r.run.world.phase, texts: texts(r), attempt: r.run.world.attempt });

/** Standing still long enough for the pass to end. */
function stand(r: Run): void {
  for (let i = 0; i < 180 && r.run.world.phase === 'driving'; i++) r.run.step(input({ brake: 0.6, handbrake: !!r.spec.endOnHandbrake }));
}

const drive = (r: Run, gear: 'D' | 'R', points: Spot[]) => {
  try {
    follow(r.run, r.road, r.car, { gear, points }, () => {});
  } catch (error) {
    // The pass may end while the leg is still creeping up to its last point.
    if (r.run.world.phase === 'driving') throw error;
  }
};

/** Where the rear axle stands when the car is in the middle of the bay. */
function inside({ spec, car }: Run): { at: Spot; degrees: number } {
  const bay = spec.parkIn!;
  const back = car.length / 2 - car.rearOverhang;
  const turn = (bay.angle * Math.PI) / 180;
  return { at: [bay.s - back * Math.cos(turn), bay.t - back * Math.sin(turn)], degrees: bay.angle };
}

/** Past the bay, look all round, then back into it. `looks: false` skips the looking. */
export function backIn(r: Run, radius = 4.2, looks = true): void {
  const { at, degrees } = inside(r);
  const { s, t } = r.spec.start;
  const turn = (Math.abs(degrees) * Math.PI) / 180;
  const straight = (Math.abs(t - at[1]) - radius * (1 - Math.cos(turn))) / Math.sin(turn);
  const out = path(at, degrees, [straight], [radius, -degrees], [1]);
  drive(r, 'D', path([s, t], 0, [out.at(-1)![0] - s]));
  park(r.run);
  if (looks) for (const look of BEHIND) r.run.step(input({ brake: 0.6, look }));
  drive(r, 'R', [...out].reverse());
  stand(r);
}

/** Looks, then drives forwards into the bay. */
export function driveIn(r: Run, radius = 3.9): void {
  const { at, degrees } = inside(r);
  const { s, t } = r.spec.start;
  const turn = (Math.abs(degrees) * Math.PI) / 180;
  const straight = (Math.abs(at[1] - t) - radius * (1 - Math.cos(turn))) / Math.sin(turn);
  const lead = at[0] - radius * Math.sin(turn) - straight * Math.cos(turn) - s;
  for (const look of BEHIND) r.run.step(input({ brake: 0.6, look }));
  drive(r, 'D', path([s, t], 0, [lead], [radius, degrees], [straight]));
  stand(r);
}

/** Straight up the lane, the front bumper `short` metres before the far line. */
export function toMark(r: Run, short = 0.15): void {
  const { s, t } = r.spec.start;
  const axle = r.spec.stopIn!.to - short - r.car.wheelbase - r.car.frontOverhang;
  drive(r, 'D', path([s, t], 0, [axle - s]));
  stand(r);
}

/**
 * The slope of park.3: up to `front` metres of bumper in pass `s`, hold it
 * there on the handbrake with the wheels turned by `steer`, and in a stop-and-go
 * pass move off again. `handbrake: false` moves off on the foot brake alone.
 */
export function onSlope(r: Run, { steer = 0, handbrake = true } = {}): void {
  const { run, car, spec } = r;
  const manual = r.gearbox === 'manual';
  const bite = car.bite ?? USUAL_BITE;
  const { player } = run.world;
  const go = (part: Partial<DriveInput>) => run.step(input(part));
  const running = () => run.world.phase === 'driving';
  let clutch = manual ? 1 : 0;
  go({ brake: 0.6, clutch, gear: manual ? 1 : 'D' });

  /** Holds with `held`, brings the drive in, and lets go once the engine pulls. */
  const moveOff = (held: Partial<DriveInput>, pull: number) => {
    for (let i = 0; manual && clutch > bite.from - Math.sqrt(pull) * bite.span && i < 600; i++) {
      clutch -= 0.4 * DT;
      go({ ...held, clutch, throttle: clutch < bite.from ? 0.8 : 0 });
    }
    if (!manual) go({ ...held, throttle: 0.6 });
  };
  const forward = (until: number) => {
    for (let i = 0; i < 60 * 60 && running() && run.progress.u + car.wheelbase + car.frontOverhang < until; i++) {
      // The clutch comes on up while the engine holds its speed, sooner once rolling.
      if (manual && player.rpm > car.engine.idleRpm * 0.8) clutch = Math.max(0, clutch - (player.speed > 1 ? 1 : 0.12) * DT);
      go({ clutch, throttle: player.speed > 2.5 ? 0.15 : manual && player.rpm < car.engine.idleRpm * 1.5 ? 0.9 : 0.6 });
    }
  };

  moveOff({ brake: 0.6 }, 0.1);
  const stop = spec.stopIn?.from ?? 38;
  forward(stop + 1);
  clutch = manual ? 1 : 0;
  for (let i = 0; i < 600 && running() && player.speed > 0; i++) go({ brake: 1, clutch });
  for (let i = 0; i < 90 && running(); i++) go({ brake: 1, clutch, steer });
  for (let i = 0; i < 90 && running(); i++) go({ brake: 1, clutch, steer, handbrake });
  if (!running()) return;
  moveOff(handbrake ? { handbrake } : { brake: 0.6 }, handbrake ? 0.2 : 0.3);
  forward(spec.end.s + car.wheelbase + car.frontOverhang + 1);
}
