/** The one sentence on a mistake card that says what to do next time, and its number. */
import { BUSY_SCENES } from '../sim/busy.ts';
import { createPath, locate, pointOnPath, type PathPosition } from '../sim/path.ts';
import { POTHOLE_KMH } from '../sim/rules/index.ts';
import type { Mistake, ParamRule, RuleType, StarHabit, TextKey, World } from '../sim/types.ts';
import type { Params } from './i18n.ts';

/** What the sim judges by where the level gives no number of its own (src/sim/rules.ts). */
const KMH: Partial<Record<RuleType, number>> = { zoneSpeed: 25, busSpeed: 15, reverseSpeed: 6, humpSpeed: 20, junctionSpeed: 15 };
const SECONDS: Partial<Record<RuleType, number>> = { movedIntoRoadUser: 3, joinedInFront: 5, tooClose: 1.5 };
const METRES: Partial<Record<RuleType, number>> = { reversedToward: 3, stopTooFar: 0.5 };

/** A stop that was not made is one rule with several reasons, and these have a line of their own. */
const REASONS: Partial<Record<TextKey, TextKey>> = {
  'stop.left_waiting': 'next.left_waiting',
  'stop.getting_on': 'next.getting_on',
  'drive.past_end': 'next.past_end',
  'drive.left_bay': 'next.left_bay',
  // A touch is told by the thing touched and how it came.
  'level.1_1.was_here': 'next.beside',
  'level.1_1.left_side': 'next.van',
  'road.no_room': 'next.meet_narrow',
  'road.back_up': 'next.back_up',
  'yard.front_touched': 'next.front',
  'yard.back_touched': 'next.back',
  'yard.side_touched': 'next.side',
  'park.zigzag.touched': 'park.next.zigzag',
  'park.off_road': 'park.next.off_road',
  'town.ran_red': 'next.ran_red',
  'town.ran_gate': 'next.ran_gate',
  'town.ran_amber': 'next.ran_amber',
  'town.still_inside': 'next.still_inside',
  'town.road_full': 'next.road_full',
  'town.queue_contact': 'next.road_full',
  'town.train_coming': 'next.no_gate',
  'town.no_gate': 'next.no_gate',
  'town.on_crossing': 'next.on_zebra',
  'town.too_fast_mouth': 'next.too_fast_mouth',
};

/** Cards for the kerb at a turn, where the inside and the outside need opposite advice. */
const TURN_KERBS: ReadonlySet<TextKey> = new Set(['town.kerb', 'town.lights_kerb']);
/** Metres each way over which the road is read for a turn, and how much it must turn there, rad. */
const AROUND = 8;
const TURNING = 0.3;

/** Whether the vehicle left the road on the inside of a turn: it turned too soon, not too late. */
function insideTurn(world: World): boolean {
  const pass = world.level.passes.find((p) => p.id === world.config?.pass);
  if (!pass) return false;
  const path = createPath(world.roads, pass.path);
  const { x, z } = world.player;
  const point = (u: number, t: number) => pointOnPath(path, u, t, { x: 0, y: 0, z: 0, heading: 0 });
  // The nearest piece of the path: `locate` looks only next to the one it is given.
  let near: PathPosition | undefined;
  let nearest = Infinity;
  for (let pathIndex = 0; pathIndex < path.pieces.length; pathIndex++) {
    const at = locate(path, x, z, { u: 0, t: 0, s: 0, pathIndex, roadIndex: -1 });
    const on = point(at.u, at.t);
    const away = Math.hypot(on.x - x, on.z - z);
    if (away < nearest) [near, nearest] = [at, away];
  }
  if (!near) return false;
  const change = point(near.u + AROUND, 0).heading - point(near.u - AROUND, 0).heading;
  // Positive for a right turn, and `t` is positive right of centre.
  const turn = Math.atan2(Math.sin(change), Math.cos(change));
  return Math.abs(turn) > TURNING && Math.sign(near.t) === Math.sign(turn);
}

/** The words for a habit: the look before braking names its mirror, as the lesson does. */
export function habitKey(habit: StarHabit): TextKey {
  const mirror = habit.type === 'lookedBefore' && habit.before === 'braking' && habit.looks.join() === 'insideMirror';
  return mirror ? 'habit.lookedBefore.mirrorBraking' : `habit.${habit.type}`;
}

interface NextTime {
  next: TextKey;
  params: Params;
}

/** `vSafe` is the speed, m/s, that was safe where the mistake began. */
export function nextTime(world: World, { rule, text }: Mistake, vSafe: number): NextTime {
  const own = world.level.rules?.find((r) => r.type === rule && r.text === text) as ParamRule | undefined;
  const children = text === 'busy.children.poor' ? BUSY_SCENES.children.kmh : undefined;
  const params: Params = {};
  const hole = rule === 'potholeSpeed' ? (POTHOLE_KMH[world.vehicle.family] ?? 20) : undefined;
  // A bend with a figure of its own names that one every time, as its hint does. Else whole fives.
  const speed = rule === 'tooFast' ? (own?.kmh ?? Math.max(5, Math.floor((vSafe * 3.6) / 5) * 5)) : (children ?? hole ?? own?.kmh ?? KMH[rule]);
  // A junction is judged with a little room over the speed its hints name; the card names that one.
  if (speed !== undefined) params.speed = rule === 'junctionSpeed' ? Math.floor(speed / 5) * 5 : speed;
  const seconds = own?.within ?? SECONDS[rule];
  if (seconds !== undefined) params.seconds = seconds;
  const metres = own?.distance ?? METRES[rule];
  if (metres !== undefined) params.metres = metres;
  const turn = rule === 'wheelsWrong' ? `.${own?.turn ?? 'left'}` : '';
  const inside = TURN_KERBS.has(text) && insideTurn(world) ? '.inside' : '';
  return { next: REASONS[text] ?? `next.${rule}${turn}${inside}`, params };
}
