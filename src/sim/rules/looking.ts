/** What the player looked at and since when, and the zone a rule is set in. */
import { EPSILON, type RuleContext } from './base.ts';
import type { LookState, LookTarget } from '../types.ts';

/** A side is checked by either of its targets. */
export const SIDE: Record<LookTarget, string> = {
  insideMirror: 'inside',
  leftMirror: 'left',
  leftShoulder: 'left',
  rightMirror: 'right',
  rightShoulder: 'right',
  rear: 'rear',
  roadMirror: 'road',
};
export const isMirror = (target: LookTarget): boolean => target.endsWith('Mirror');
/** Zones other than the bend and the yard are set with `from` and `to`. */
export function inZone(zone: string | undefined, context: RuleContext): boolean {
  return zone === 'bend' ? context.inBend : zone === 'yard' ? context.inYard : true;
}

function lookedSince(looks: LookState, target: LookTarget, from: number): boolean {
  const at = looks.last[target];
  return at !== undefined && at >= from - EPSILON;
}

/** True if the vehicle has looks among `wanted` and none was made since `from`. */
export function noneSince(wanted: (target: LookTarget) => boolean, from: number, context: RuleContext): boolean {
  let has = false;
  for (const target of context.vehicleLooks) {
    if (!wanted(target)) continue;
    if (lookedSince(context.looks, target, from)) return false;
    has = true;
  }
  return has;
}

/** True if a side named in `targets`, that the vehicle can check, has no look since `from`. */
export function sideMissed(targets: LookTarget[], from: number, context: RuleContext): boolean {
  return targets.some((target) => noneSince((other) => SIDE[other] === SIDE[target] && targets.includes(other), from, context));
}
