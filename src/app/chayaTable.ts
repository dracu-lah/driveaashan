/**
 * "Chaya table": where the learner and an oncoming vehicle met, laid out in
 * road coordinates from the recording, and the judging of where one could wait.
 * `u` is metres ahead of the learner's place at the meeting, `t` metres right
 * of the centre line. Loaded with a drive, never at the start.
 */
import { locate, pieceIndexAt, widthsOnPath, type PathPosition } from '../sim/path.ts';
import { createFrame, type Recorder } from '../sim/recorder.ts';
import { ACTOR_SHAPES } from '../sim/traffic.ts';
import type { ActorType, TextKey } from '../sim/types.ts';
import { frontReach } from '../sim/vehicle/shape.ts';
import type { Sim } from '../sim/world.ts';

export interface Spot {
  u: number;
  t: number;
}

export interface Body {
  front: number;
  rear: number;
  width: number;
}

export interface Meet {
  you: Body;
  /** The oncoming one: its front points towards smaller `u`. */
  other: Body;
  /** Paved width left and right of the centre line where they met. */
  road: { left: number; right: number };
  /** The learner's lane position at the meeting. */
  t: number;
  /** Where the other one went, oldest first. */
  track: Spot[];
}

export type Verdict = 'good' | 'past' | 'over' | 'inway';

/** The stretch of road on the table, metres from the meeting. */
export const BEHIND_M = 20;
export const AHEAD_M = 10;

/** Room kept between sides. */
const SIDE_ROOM = 0.3;
/** A spot this far beyond the meeting still counts as there. */
const SLACK = 1;
/** Nose to nose or alongside: further apart than this along the road, they did not meet. */
const MET_WITHIN = 8;
/** Of the recorded steps, one in this many goes on the track. */
const EVERY = 15;

/** Vehicles only: nobody waits at a table for a walker or a dog. */
const VEHICLES: ReadonlySet<ActorType> = new Set(['car', 'scooter', 'auto', 'cycle', 'lorry', 'bus']);

export function judge(meet: Meet, spot: Spot): Verdict {
  const { you, other, road, track } = meet;
  if (spot.u > SLACK) return 'past';
  // Where the road has no room on one side, the line cannot be asked for.
  if (road.left >= you.width && spot.t + you.width / 2 > 0.05) return 'over';
  const apart = (you.width + other.width) / 2 + SIDE_ROOM;
  const beside = (at: Spot): boolean => Math.abs(at.t - spot.t) < apart;
  const hit = track.some((at) => beside(at) && spot.u - you.rear < at.u + other.rear && spot.u + you.front > at.u - other.front);
  // The recording may end before it has gone by; it carries on in its lane.
  const last = track.reduce((low, at) => (at.u < low.u ? at : low));
  return hit || (beside(last) && spot.u - you.rear < last.u) ? 'inway' : 'good';
}

export const VERDICT_LINES: Record<Verdict, TextKey> = {
  good: 'table.good',
  past: 'table.past',
  over: 'table.over',
  inway: 'table.inway',
};

/** The closest the recording came to an oncoming vehicle, or null if none was met. */
export function captureMeet(run: Sim, recorder: Recorder): Meet | null {
  const { world, path } = run;
  const frame = createFrame();
  let index = -1;
  let at = -1;
  let least = Infinity;
  for (let i = recorder.length - 1; i >= 0; i--) {
    recorder.read(i, frame);
    for (let a = 0; a < frame.actorCount; a++) {
      const actor = frame.actors[a]!;
      if (!actor.visible || !VEHICLES.has(world.actors[a]!.type) || Math.cos(actor.heading - frame.player.heading) > -0.5) continue;
      const apart = Math.hypot(actor.x - frame.player.x, actor.z - frame.player.z);
      if (apart < least) [least, index, at] = [apart, a, i];
    }
  }
  if (index < 0) return null;

  const type = world.actors[index]!.type;
  const shape = ACTOR_SHAPES[type];
  const you: Body = { front: frontReach(world.vehicle), rear: world.vehicle.rearOverhang, width: world.vehicle.width };
  const position: PathPosition = { u: 0, t: 0, s: 0, pathIndex: pieceIndexAt(path, run.progress.u), roadIndex: -1 };
  const find = (x: number, z: number): Spot => {
    const { u, t } = locate(path, x, z, position);
    return { u, t };
  };

  recorder.read(at, frame);
  const me = find(frame.player.x, frame.player.z);
  const them = find(frame.actors[index]!.x, frame.actors[index]!.z);
  const gap = them.u > me.u ? them.u - shape.front - (me.u + you.front) : me.u - you.rear - (them.u + shape.rear);
  if (gap > MET_WITHIN) return null;
  const widths = widthsOnPath(path, me.u, { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 });

  const track: Spot[] = [];
  for (let i = 0; i < recorder.length; i += EVERY) {
    recorder.read(i, frame);
    const actor = frame.actors[index]!;
    const spot = find(actor.x, actor.z);
    track.push({ u: spot.u - me.u, t: spot.t });
  }
  track.push({ u: them.u - me.u, t: them.t });
  return { you, other: { ...shape }, road: { left: widths.left, right: widths.right }, t: me.t, track };
}
