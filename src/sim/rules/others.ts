/** What the other road users are doing around the player, as rules ask it. */
import { inBay, type PlacedBay } from '../bay.ts';
import type { Range, RuleActor, RuleContext } from './base.ts';

/** Metres of movement that count as having moved off or started to reverse. */
export const MOVED = 0.5;
/** A road on which two cars fit, so the left half can be kept to. */
export const TWO_CARS = 4.8;
/** Room between sides under which two road users are in each other's way. */
const IN_PATH = 0.4;
export const WALKING = 0.1;

export const onFoot = (actor: RuleActor): boolean => actor.type === 'walker' || actor.type === 'animal';

export function inPath(actor: RuleActor, context: RuleContext): boolean {
  return Math.abs(actor.t - context.t) - actor.halfWidth - context.halfWidth < IN_PATH;
}

/** Seconds until a moving road user is beside or at the player, Infinity if none is coming. */
export function secondsAway(context: RuleContext, oncomingOnly: boolean, seenOnly = false): number {
  let least = Infinity;
  for (const actor of context.actors.values()) {
    if (!actor.present || onFoot(actor) || actor.pace <= WALKING) continue;
    const oncoming = actor.heading === 'oncoming';
    if ((oncomingOnly && !oncoming) || (seenOnly && !actor.visible)) continue;
    const low = actor.u - (oncoming ? actor.front : actor.rear);
    const high = actor.u + (oncoming ? actor.rear : actor.front);
    const front = context.u + context.front;
    const back = context.u - context.rear;
    if (oncoming ? high < back : low > front) continue;
    const gap = oncoming ? low - front : back - high;
    least = Math.min(least, gap <= 0 ? 0 : gap / (actor.pace + (oncoming ? context.speed : 0)));
  }
  return least;
}

export function near(context: RuleContext, metres: number): boolean {
  for (const actor of context.actors.values()) {
    if (actor.present && Math.hypot(actor.ahead, actor.right) <= metres) return true;
  }
  return false;
}

export function inView(context: RuleContext): boolean {
  for (const actor of context.actors.values()) if (actor.visible) return true;
  return false;
}

export function passingStopped(context: RuleContext): boolean {
  for (const actor of context.actors.values()) {
    // Its ends along the player's way, not its reference point: a bus is long.
    const same = actor.heading === 'same';
    const far = actor.ahead + (same ? actor.front : actor.rear);
    const near = actor.ahead - (same ? actor.rear : actor.front);
    if (actor.present && actor.speed === 0 && far > -context.rear - 5 && near < context.front + 12) return true;
  }
  return false;
}

/** A walker part way across, within `range` of the road line. */
export function onCrossing(context: RuleContext, range: Range): boolean {
  for (const actor of context.actors.values()) {
    if (!onFoot(actor) || actor.heading !== 'crossing' || actor.speed === 0) continue;
    if (actor.u >= range.from - 1 && actor.u <= range.to + 1) return true;
  }
  return false;
}

export function notInBay(bay: PlacedBay, context: RuleContext): boolean {
  if (Math.hypot(context.x - bay.x, context.z - bay.z) > 8) return false;
  return !inBay(bay, context.x, context.z, context.heading, context.tyres);
}

/** Someone in the next lane: coming at the player, or beside or just behind on the right. */
export function laneTaken(context: RuleContext): boolean {
  if (context.rightOfCentre > 0 && secondsAway(context, true) < 6) return true;
  for (const actor of context.actors.values()) {
    if (!actor.present || onFoot(actor) || actor.heading !== 'same' || actor.pace <= WALKING) continue;
    if (actor.right > 0.5 && actor.ahead > -10 && actor.ahead < context.front + 2) return true;
  }
  return false;
}
