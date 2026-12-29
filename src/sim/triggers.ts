/** Level beats and camera cues. Each fires once per attempt. */
import type { ActorId, Condition, Indicator, LookState, Selector, Station, Stretch } from './types.ts';

/** What a condition can ask about. */
export interface TriggerContext {
  u: number;
  /** Metres to the bend line, NaN without a bend. */
  toBend: number;
  time: number;
  /** Seconds the player has been stopped. */
  stoppedFor: number;
  speed: number;
  brake: number;
  /** `u` of the front bumper. */
  front: number;
  /** km/h the front wheels had as they first passed `station`, NaN if they have not. */
  crossedAt(station: Station): number;
  indicator: Indicator;
  handbrake: boolean;
  selector: Selector;
  looks: LookState;
  uAt(station: Station): number;
  seen(actor: ActorId): boolean;
  green(lamp: string): boolean;
  bothStopped(actor: ActorId): boolean;
  clearOf(actor: ActorId): boolean;
}

const frontIn = ({ piece, from, to }: Stretch, { front, uAt }: TriggerContext): boolean =>
  front >= uAt({ piece, s: from }) && front <= uAt({ piece, s: to });

/** Stations are reached, not merely near, so a fast car cannot skip one. */
export function met(condition: Condition, context: TriggerContext): boolean {
  if ('at' in condition) return context.u >= context.uAt(condition.at);
  if ('toBend' in condition) return context.toBend <= condition.toBend;
  if ('seen' in condition) return context.seen(condition.seen);
  if ('green' in condition) return context.stoppedFor > 0 && frontIn(condition.front, context) && context.green(condition.green);
  if ('bothStopped' in condition) return context.bothStopped(condition.bothStopped);
  if ('clearOf' in condition) return context.clearOf(condition.clearOf);
  if ('stopped' in condition) {
    return context.stoppedFor >= condition.stopped && (!condition.front || frontIn(condition.front, context));
  }
  if ('coasting' in condition) {
    return context.brake < 0.05 && Math.abs(context.speed) > 2 && frontIn(condition.coasting, context);
  }
  if ('crossed' in condition) {
    const kmh = context.crossedAt(condition.crossed);
    const { under = Infinity, over = -Infinity } = condition;
    return context.u >= context.uAt(condition.judged) && kmh < under && kmh >= over;
  }
  if ('look' in condition) return context.looks.last[condition.look] !== undefined;
  if ('signalled' in condition) return context.indicator === condition.signalled;
  if ('handbrake' in condition) return context.handbrake === condition.handbrake;
  if ('selector' in condition) return context.selector === condition.selector;
  if ('above' in condition) return Math.abs(context.speed) * 3.6 > condition.above;
  if ('below' in condition) return Math.abs(context.speed) * 3.6 < condition.below;
  return context.time >= condition.after;
}
