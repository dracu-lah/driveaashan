/**
 * What the instructor says while backing into a space (park.1 and park.7 with
 * help): which way the wheel goes and when, worked out from where the car is.
 * Two curves at full lock for the kerbside gap, one for the slanted bay. Reads
 * the sim and never touches it.
 */
import { lanePoint } from '../sim/road/lane.ts';
import { turning } from '../sim/road/turning.ts';
import type { TextKey } from '../sim/types.ts';
import type { Sim } from '../sim/world.ts';

export interface ParkLine {
  key: TextKey;
  /** The way the wheel is to go now, for the arrow by it. */
  turn?: 'left' | 'right';
}

/** Seconds of the car's own motion the word comes early: hearing it and turning the wheel take that long. */
const LEAD = 0.4;
/** Seconds more that the wheel takes from one lock to the other, while the car goes on as it points. */
const SWAP = 0.9;
/** The nose counts as in line within this, radians. */
const IN_LINE = 0.05;
/** Metres past the last place to begin the curve from which it is said to stop and choose R. */
const PAST = 0.6;
/** Metres past it from which the space is well behind. */
const FAR = 3;
/** Metres short of that place from which backing cannot make it. */
const SHORT = 0.8;
/** Metres a second under which the car stands. */
const STILL = 0.1;

export function createParkGuide() {
  const at = { x: 0, z: 0, heading: 0 };
  let phase: 'straight' | 'first' | 'second' | 'hold' | 'stop' = 'straight';
  /** A word once given is not taken back as the car settles. */
  let choose = false;
  let from: unknown;

  return function line({ world, pass, ground }: Sim): ParkLine | null {
    const { player, vehicle } = world;
    const parallel = pass.ground?.shape === 'parallel';
    const bay = world.level.id === 'park.1' ? pass.parkIn : undefined;
    if (!pass.prompted || (!parallel && !bay) || player.handbrake) return null;

    // Where the rear axle should end, and the way the nose then points.
    const back = vehicle.length / 2 - vehicle.rearOverhang;
    const target = parallel ? ground!.places[0]!.stand : bay!;
    const road = world.roads[target.piece]!;
    lanePoint(road, target.s, target.t, false, at);
    const angle = ((parallel ? 0 : bay!.angle) * Math.PI) / 180;
    const way = at.heading + angle;
    const tx = at.x - (parallel ? 0 : back * Math.sin(way));
    const tz = at.z + (parallel ? 0 : back * Math.cos(way));
    const left = target.t < pass.start.t;
    const mirror = left ? 1 : -1;

    // Where the car will be once the word is acted on.
    const x = player.x + player.speed * LEAD * Math.sin(player.heading) - tx;
    const z = player.z - player.speed * LEAD * Math.cos(player.heading) - tz;
    const along = x * Math.sin(way) - z * Math.cos(way);
    const across = (x * Math.cos(way) + z * Math.sin(way)) * mirror;
    const swing = (player.speed * Math.tan(player.steer) * LEAD) / vehicle.wheelbase;
    const off = player.heading + swing - way;
    const nose = Math.atan2(Math.sin(off), Math.cos(off)) * mirror;

    const r = turning(vehicle).r;
    /** Sideways room to the line of the space. */
    const room = parallel ? across : -across;
    // How far the car still is from where the first curve begins, going forward.
    const spare = parallel
      ? along - 2 * r * Math.sin(Math.acos(1 - Math.min(Math.max(room, 0), 2 * r) / (2 * r)))
      : room - r * (1 - Math.cos(angle));

    const reversing = player.selector === 'R' || player.gear < 0;
    if (from !== pass) choose = false;
    if (!reversing || from !== pass) {
      from = pass;
      phase = 'straight';
    } else choose = false;
    if (!reversing) {
      // Once stopped where backing works, or well past it, the word is R.
      choose = spare > PAST || (spare > -SHORT / 2 && (choose || Math.abs(player.speed) < STILL));
      if (choose) return { key: spare > FAR ? 'park.guide.past' : 'park.guide.r' };
      return { key: parallel ? 'park.parallel.start' : 'park.back.go_past' };
    }

    const side = left ? 'left' : 'right';
    const other = left ? 'right' : 'left';
    if (phase === 'straight') {
      if (spare < -SHORT && Math.abs(nose + (parallel ? 0 : angle * mirror)) < IN_LINE) return { key: 'park.guide.more' };
      if (spare <= 0) phase = 'first';
    }
    if (phase === 'first') {
      if (!parallel && nose > -IN_LINE) phase = 'hold';
      // The other curve now takes up just the room that is left.
      else if (parallel && nose > IN_LINE && across <= r * (1 - Math.cos(nose)) + Math.abs(player.speed) * SWAP * Math.sin(nose)) phase = 'second';
    }
    if (phase === 'second' && nose < IN_LINE) phase = 'hold';
    if (phase === 'hold' && along <= 0) phase = 'stop';

    if (phase === 'straight') return { key: 'park.guide.straight' };
    if (phase === 'first') return { key: `park.guide.${side}`, turn: side };
    if (phase === 'second') return { key: `park.guide.${other}`, turn: other };
    return { key: phase === 'stop' ? 'park.guide.stop' : 'park.guide.hold' };
  };
}
