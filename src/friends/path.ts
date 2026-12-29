/**
 * The way a car went: a point every 25 cm of way, one at every
 * change of direction and one at the end. Nothing in it depends on how fast
 * anybody drove. Points are whole numbers in the frame of the card's start
 * pose: `x` right and `z` back in 2 cm, `h` in 1/512 turn.
 */
import { overlaps, placeFootprint } from '../sim/contact.ts';
import type { Point2, Vehicle } from '../sim/types.ts';
import { footprintOf } from '../sim/vehicle/shape.ts';
import { MAX_POINTS, MAX_REVERSALS, MAX_TOUCHES, turnBetween } from './link.ts';

export interface PathPoint {
  x: number;
  z: number;
  h: number;
}

export interface Touch {
  point: number;
  /** A name in `objects` of `content/friends/numbers.json`. */
  object: string;
}

export interface CarPose {
  x: number;
  z: number;
  heading: number;
}

/** What a way is judged against, in world metres. Only things that never move. */
export interface CardGround {
  start: CarPose;
  area: { minX: number; maxX: number; minZ: number; maxZ: number };
  objects: { object: string; points: Point2[] }[];
}

const UNIT = 0.02;
const SPACING = 0.25;
/** Metres the other way before it counts as a change of direction. */
const TURNED = 0.02;
const TURN = Math.PI * 2;
/** How deep a way may cut into something the link names no touch of, metres. */
const DEPTH = 0.15;
/** Points either side of a named touch that it covers. */
const NEAR = 4;

export function quantise(pose: CarPose, start: CarPose): PathPoint {
  const dx = pose.x - start.x;
  const dz = pose.z - start.z;
  const sin = Math.sin(start.heading);
  const cos = Math.cos(start.heading);
  const h = Math.round(((pose.heading - start.heading) / TURN) * 512);
  return {
    x: Math.round((dx * cos + dz * sin) / UNIT) + 0,
    z: Math.round((dz * cos - dx * sin) / UNIT) + 0,
    h: ((h % 512) + 512) % 512,
  };
}

export function worldPose(point: PathPoint, start: CarPose): CarPose {
  const x = point.x * UNIT;
  const z = point.z * UNIT;
  const sin = Math.sin(start.heading);
  const cos = Math.cos(start.heading);
  return { x: start.x + x * cos - z * sin, z: start.z + x * sin + z * cos, heading: start.heading + (point.h / 512) * TURN };
}

export interface Recorder {
  /** The pose after each step. Make a new recorder when the try starts again. */
  add(pose: CarPose): void;
  /** A touch began where the car is now. */
  touch(object: string): void;
  /** The driver began to reverse. */
  reversed(looked: boolean): void;
  /** The way so far, ending where the car stands. `whole` is false if it outgrew a link. */
  way(): { points: PathPoint[]; touches: Touch[]; looked: boolean[]; whole: boolean };
}

export function createRecorder(start: CarPose): Recorder {
  const points: PathPoint[] = [quantise(start, start)];
  const touches: Touch[] = [];
  const looked: boolean[] = [];
  let whole = true;
  const last: CarPose = { ...start };
  /** Where the way in the present direction has got to; `last` is past it while turning. */
  const tip: CarPose = { ...start };
  let way = 0;
  let back = 0;
  let direction = 0;

  const push = (pose: CarPose): void => {
    const point = quantise(pose, start);
    const end = points[points.length - 1];
    if (point.x === end.x && point.z === end.z && point.h === end.h) return;
    if (points.length < MAX_POINTS) points.push(point);
    else whole = false;
  };

  /** `length` metres on from `tip` to `to`, leaving a point every 25 cm. */
  const advance = (to: CarPose, length: number): void => {
    let done = 0;
    while (way + length - done >= SPACING - 1e-9) {
      done += SPACING - way;
      way = 0;
      const share = Math.min(1, done / length);
      push({
        x: tip.x + (to.x - tip.x) * share,
        z: tip.z + (to.z - tip.z) * share,
        heading: tip.heading + (to.heading - tip.heading) * share,
      });
    }
    way += length - done;
    Object.assign(tip, to);
  };

  return {
    add(pose) {
      const dx = pose.x - last.x;
      const dz = pose.z - last.z;
      const length = Math.hypot(dx, dz);
      if (length === 0) return;
      const sign = dx * Math.sin(pose.heading) - dz * Math.cos(pose.heading) < 0 ? -1 : 1;
      direction ||= sign;
      Object.assign(last, pose);
      if (sign !== direction) {
        back += length;
        if (back <= TURNED) return;
        push(tip);
        direction = sign;
        way = 0;
        advance(pose, back);
        back = 0;
      } else {
        back = 0;
        advance(pose, Math.hypot(pose.x - tip.x, pose.z - tip.z));
      }
    },
    touch(object) {
      if (touches.length < MAX_TOUCHES) {
        push(last);
        touches.push({ point: points.length - 1, object });
      }
    },
    reversed(didLook) {
      if (looked.length < MAX_REVERSALS) looked.push(didLook);
    },
    way() {
      const all = [...points];
      const end = quantise(last, start);
      const before = all[all.length - 1];
      if (all.length < 2 || end.x !== before.x || end.z !== before.z || end.h !== before.h) {
        if (all.length < MAX_POINTS) all.push(end);
        else whole = false;
      }
      return { points: all, touches: touches.map((t) => ({ ...t })), looked: [...looked], whole };
    },
  };
}

type PathProblem = 'area' | 'turn' | 'touch';

/**
 * Why this vehicle cannot have gone this way on this card, or null. The way has
 * already passed the limits of the link, which include the start and the steps.
 */
export function checkPath(
  run: { points: PathPoint[]; touches: Touch[] },
  ground: CardGround,
  vehicle: Vehicle,
): PathProblem | null {
  const { area, start, objects } = ground;
  // Smallest circle plus 10%, and a unit of rounding in heading and in each end.
  const sharpest = (1.1 * Math.tan(vehicle.deltaLock)) / vehicle.wheelbase;
  const shrunk = footprintOf({
    ...vehicle,
    width: vehicle.width - 2 * DEPTH,
    frontOverhang: vehicle.frontOverhang - DEPTH,
    rearOverhang: vehicle.rearOverhang - DEPTH,
  });
  const outline = shrunk.map(() => ({ x: 0, z: 0 }));
  for (const [i, point] of run.points.entries()) {
    const { x, z, heading } = worldPose(point, start);
    if (x < area.minX || x > area.maxX || z < area.minZ || z > area.maxZ) return 'area';
    const before = run.points[i - 1];
    if (before) {
      const way = (Math.hypot(point.x - before.x, point.z - before.z) + 1.5) * UNIT;
      if ((Math.abs(turnBetween(before.h, point.h)) - 1) * (TURN / 512) > way * sharpest) return 'turn';
    }
    placeFootprint(shrunk, x, z, heading, outline);
    for (const { object, points } of objects) {
      if (!cuts(outline, points)) continue;
      if (!run.touches.some((t) => t.object === object && Math.abs(t.point - i) <= NEAR)) return 'touch';
    }
  }
  return null;
}

/** Whether the outline reaches any edge of a shape. */
function cuts(outline: Point2[], shape: Point2[]): boolean {
  return shape.some((p, i) => overlaps(outline, [shape[(i + shape.length - 1) % shape.length], p]));
}
