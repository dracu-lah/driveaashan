/**
 * How far the driver sees at night: beam, glare and road users without lights.
 * The picture draws from the same numbers (`src/render/town/night.ts`), so what
 * counts as seen is what is on the screen. All distances are ours.
 */
import type { Actor } from '../traffic.ts';
import type { ActorSpec, ActorState, PlayerState } from '../types.ts';
import type { Town } from './town.ts';

/** Metres seen from the driver's eye. */
export const BEAM = { dip: 30, high: 80 } as const;
/** While a high beam faces the driver. */
export const DAZZLED = 15;
const GLARE_WITHIN = 60;
/** How far the tail lamps still show what is behind. */
const BEHIND = 10;

/** People and animals carry no lamps; a vehicle does unless its level says `beam: 'none'`. */
export const hasLamps = (spec: ActorSpec): boolean => spec.beam !== 'none' && spec.type !== 'walker' && spec.type !== 'animal';

/** Metres `at` lies in front of the player, negative behind. */
export const aheadOfPlayer = (player: Readonly<PlayerState>, at: { x: number; z: number }): number =>
  (at.x - player.x) * Math.sin(player.heading) - (at.z - player.z) * Math.cos(player.heading);

/** A high beam in view, facing the driver, that has not passed yet. */
export function dazzles(player: Readonly<PlayerState>, spec: ActorSpec, state: ActorState): boolean {
  if (spec.beam !== 'high' || !state.visible || Math.cos(state.heading - player.heading) > -0.5) return false;
  const ahead = aheadOfPlayer(player, state);
  return ahead > 0 && ahead <= GLARE_WITHIN;
}

export const beamReach = (player: Readonly<PlayerState>, dazzled: boolean): number => (dazzled ? DAZZLED : BEAM[player.beam]);

const reachNow = (town: Town): number =>
  beamReach(town.world.player, town.actors.some((a) => dazzles(town.world.player, a.spec, a.state)));

/** `seen` is the farthest `u` in view by day; `eyeU` is the driver's eye. */
export function reach(town: Town, seen: number, eyeU: number): number {
  return town.world.light === 'night' ? Math.min(seen, eyeU + reachNow(town)) : seen;
}

export function lightSees(town: Town, actor: Actor): boolean {
  if (town.world.light !== 'night' || hasLamps(actor.spec)) return true;
  const ahead = aheadOfPlayer(town.world.player, actor.state) - town.world.vehicle.eye.ahead;
  return ahead >= -BEHIND && ahead <= reachNow(town);
}
