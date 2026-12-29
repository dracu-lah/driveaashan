/**
 * Other road users. Each is placed by `u` along the pass path and
 * `t` in the player's driving direction. A tied one is kept out of sight until
 * the player reaches its meeting point, then drives itself. Walkers and animals
 * always step clear.
 */
import { inBlindSpot } from './blindspot.ts';
import { overlaps } from './contact.ts';
import type { Path } from './path.ts';
import { isPassenger, stepPassenger } from './stops.ts';
import type { Point2, SimEvent } from './types.ts';
import { type Actor, type Ahead, type ActorContext, placeActor, actorSeen } from './traffic/actor.ts';
import { moveTied, honk, drive } from './traffic/moving.ts';
export { ACTOR_SHAPES, bodySeen, clearOf, createActor, placeActor, type Actor, type ActorContext, type Ahead } from './traffic/actor.ts';

const HORN_HEARD = 120;

const onFoot = (actor: Actor): boolean => actor.spec.type === 'walker' || actor.spec.type === 'animal';

/** A walker or animal is never touched: it jumps sideways out of the player's way. */
function stepClear(actor: Actor, path: Path, ahead: Ahead, player: Point2[]): void {
  const sign = Math.sign(actor.t - ahead.t) || -1;
  for (let i = 0; i < 60 && overlaps(player, actor.polygon); i++) {
    actor.t += sign * 0.2;
    placeActor(actor, path);
  }
}

const unchecked = (actor: Actor, ahead: Ahead): boolean =>
  inBlindSpot(actor.polygon, ahead.eye, ahead.middle, ahead.heading, ahead.halfWidth, ahead.looks, ahead.time);

/**
 * One step of one road user. It never moves into a player who is standing still.
 * `player` is the player's outline; `events` gets `seen` and `hornReply`.
 */
export function stepActor(
  actor: Actor,
  context: ActorContext,
  ahead: Ahead,
  player: Point2[],
  events: SimEvent[],
  dt: number,
): void {
  const { state } = actor;
  const { defaults } = context;
  if (isPassenger(state.after)) {
    const turn = stepPassenger(actor, context, ahead, events, dt);
    placeActor(actor, context.path);
    state.heading += turn;
  } else if (state.phase === 'tied') {
    moveTied(actor, context, ahead);
  } else if (state.phase !== 'waiting' && !actor.gone) {
    const u = actor.u;
    const t = actor.t;
    drive(actor, context, ahead, events, dt);
    placeActor(actor, context.path);
    if (ahead.stopped && !onFoot(actor) && overlaps(player, actor.polygon)) {
      actor.u = u;
      actor.t = t;
      state.speed = 0;
      placeActor(actor, context.path);
    }
  }
  // A passenger walks right up to the door while the vehicle stands.
  const boarding = isPassenger(state.after) && ahead.stopped;
  if (onFoot(actor) && !boarding && state.phase !== 'tied' && !actor.gone) stepClear(actor, context.path, ahead, player);
  state.visible =
    state.phase !== 'tied' && actorSeen(actor, context.blocking, ahead.eye) && (context.inView?.(actor) ?? true) && !(defaults.blindSpots && unchecked(actor, ahead));
  if (state.visible && state.seenAt < 0) {
    state.seenAt = ahead.time;
    if (state.phase === 'waiting') state.phase = 'free';
    events.push({ type: 'seen', actor: state.id });
  }
  if (ahead.time >= actor.replyAt) {
    actor.replyAt = NaN;
    honk(actor, ahead, events);
  }
  state.horn = ahead.time < actor.hornUntil;
}

/** The player has sounded the horn: a road user that answers does so once. */
export function hearHorn(actor: Actor, ahead: Ahead): void {
  const delay = actor.spec.replyToHorn;
  if (delay === undefined || actor.replyAt !== Infinity || actor.gone) return;
  if (Math.abs(actor.u - ahead.u) <= HORN_HEARD) actor.replyAt = ahead.time + delay;
}

interface Stopper {
  speed: number;
  delay: number;
  brake: number;
}

/**
 * Metres left between the player and another road user who both stop on seeing
 * each other `distance` apart. `slope` is the road angle, positive when the
 * player is going uphill, so the other is going down. At least 2 m must be left.
 */
export function fairGap(distance: number, player: Stopper, other: Stopper, slope: number): number {
  const stop = ({ speed, delay, brake }: Stopper, up: number) => speed * delay + speed ** 2 / (2 * (brake + 9.81 * Math.sin(up)));
  return distance - stop(player, slope) - stop(other, -slope);
}
