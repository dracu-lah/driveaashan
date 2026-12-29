/**
 * People who wait at a stop, get on and get down. For a level: a `walker` with `parkedAt` (the stop), `side: 'left'` and
 * `after: 'board'` waits there; `after: 'alight'` rides along until the vehicle
 * stands there. They wait off the road, and move toward the vehicle only while it
 * stands.
 */
import type { Actor, ActorContext, Ahead } from './traffic.ts';
import { pointOnPath, widthsOnPath, type PathPoint } from './path.ts';
import type { Widths } from './road/surface.ts';
import type { AfterAction, SimEvent, Vehicle } from './types.ts';

export interface DoorPlace {
  /** It takes passengers. */
  carries: boolean;
  /** The step on the left side, metres ahead of the reference point. */
  ahead: number;
  /** A door that has to be open. */
  needsDoor: boolean;
}

const HEAVY_CARRIERS: ReadonlySet<string> = new Set(['bus', 'schoolBus', 'van']);

export function doorOf(vehicle: Vehicle): DoorPlace {
  if (vehicle.family === 'heavy') {
    // The front door of the model, just behind the nose.
    return {
      carries: HEAVY_CARRIERS.has(vehicle.id),
      ahead: vehicle.wheelbase + vehicle.frontOverhang - 0.95,
      needsDoor: true,
    };
  }
  // An auto's rear bench, between the axles.
  const carries = vehicle.family === 'threeWheeler' && vehicle.id !== 'goodsAuto';
  return { carries, ahead: vehicle.wheelbase * 0.2, needsDoor: false };
}

/** Metres past the paved edge where they wait. */
export const KERB = 0.4;
/** Seconds the vehicle must have stood before anyone moves. */
const SETTLED = 1;
/** Farthest they walk to the step, sideways and along the road, m. Our choice. */
export const REACH = 2.5;
const ALONG = 6;
/** Room between the step and the side of the vehicle, m. */
const STEP = 0.35;
/** They wave at a vehicle this near that has not reached them, m. */
const WAVE = 40;
/** One who has got down walks this far back and farther from the road. */
const OFF_BACK = 3;
const OFF_OUT = 1;

export const isPassenger = (after: AfterAction): boolean => after === 'board' || after === 'alight';

/** One who waits faces back along the road, where the vehicle comes from, and a little across it. */
const WATCHING = 2.4;

const road: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };
const widths: Widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };
const spot = { u: 0, t: 0 };

/** Lane position of one waiting at `u`, left of the paved road. */
export function kerbT(context: ActorContext, u: number): number {
  widthsOnPath(context.path, u, widths);
  return -(widths.left + KERB);
}

/** Where the step is, beside the left of the vehicle, in path coordinates. */
function stepSpot(context: ActorContext, ahead: Ahead): void {
  const turn = ahead.heading - pointOnPath(context.path, ahead.u, 0, road).heading;
  const out = ahead.halfWidth + STEP;
  spot.u = ahead.u + ahead.stop.ahead * Math.cos(turn) + out * Math.sin(turn);
  spot.t = ahead.t + ahead.stop.ahead * Math.sin(turn) - out * Math.cos(turn);
}

/** How far right of the road's heading the walker last turned. */
let facing = 0;

/** True once there. */
function walk(actor: Actor, u: number, t: number, dt: number): boolean {
  const du = u - actor.u;
  const dt2 = t - actor.t;
  const far = Math.hypot(du, dt2);
  const share = far > 0 ? Math.min(1, (actor.cruise * dt) / far) : 1;
  actor.u += du * share;
  actor.t += dt2 * share;
  actor.state.speed = far > 0.01 ? actor.cruise : 0;
  if (far > 0.01) facing = Math.atan2(dt2, du);
  return far * (1 - share) < 0.05;
}

/** Returns the way the person faces, radians right of the road's heading. */
export function stepPassenger(actor: Actor, context: ActorContext, ahead: Ahead, events: SimEvent[], dt: number): number {
  const { state, homeU, home } = actor;
  const { stop } = ahead;
  const boards = state.after === 'board';
  state.waving = false;
  state.speed = 0;
  facing = WATCHING;
  if (boards ? actor.gone : actor.gone && actor.got) return facing;
  stepSpot(context, ahead);
  const served =
    stop.carries &&
    ahead.stoppedFor >= SETTLED &&
    (!stop.needsDoor || ahead.door === 'open') &&
    Math.abs(spot.u - homeU) <= ALONG &&
    spot.t >= home - 0.2 &&
    spot.t - home <= REACH;

  if (boards) {
    if (served) {
      if (walk(actor, spot.u, spot.t, dt)) {
        actor.gone = true;
        state.speed = 0;
        state.served = true;
        events.push({ type: 'board', actor: state.id });
      }
    } else {
      walk(actor, homeU, home, dt);
      const before = actor.u - ahead.u;
      state.waving = stop.carries && !ahead.stopped && before > 0 && before <= WAVE;
    }
  } else if (!actor.got) {
    if (!served) return facing;
    actor.got = true;
    state.served = true;
    actor.gone = false;
    actor.u = spot.u;
    actor.t = spot.t;
    events.push({ type: 'alight', actor: state.id });
  } else {
    walk(actor, homeU - OFF_BACK, home - OFF_OUT, dt);
  }
  return facing;
}
