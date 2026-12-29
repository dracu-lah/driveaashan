/**
 * Our own practice grounds, built from the size of the vehicle. None is a copy
 * of a real ground and no size is verified. A ground is made on its own flat
 * frame: `u` metres ahead and `v` metres right, the vehicle starting toward +u.
 * `placeGround` lays it left of a road as a yard (`YardLayout`, the format of
 * roads/yard*.json).
 */
import { radians } from '../vehicle/data/lock.ts';
import type { PieceId, Pose, Vehicle } from '../types.ts';
import { frontReach } from '../vehicle/shape.ts';
import type { Bay, YardLayout } from './junction.ts';
import { turning } from './turning.ts';
import { zigzag } from './zigzag.ts';

export type GroundShape = 'h' | 'gate' | 'sbend' | 'parallel' | 'turn' | 'garage' | 'zigzag';

/** `m` is the room to spare that we chose. `verified` turns true only when an instructor gives the real size. */
export const SHAPES: Record<GroundShape, { m: number; verified: boolean }> = {
  h: { m: 0.6, verified: false },
  gate: { m: 0.3, verified: false },
  sbend: { m: 0.6, verified: false },
  parallel: { m: 0.6, verified: false },
  turn: { m: 0.6, verified: false },
  garage: { m: 0.4, verified: false },
  zigzag: { m: 1, verified: false },
};

export type Spot = [u: number, v: number];

/** A place to stop at. `angle` is the way the vehicle faces there, degrees from +u. */
export interface Place {
  u: number;
  v: number;
  angle: number;
  width: number;
  length: number;
  /** Every wheel inside, not only the middle of the vehicle. */
  whole?: boolean;
  /** Where the rear axle stands to begin again from here. */
  stand: Spot;
}

export interface Ground {
  shape: GroundShape;
  verified: boolean;
  /** Where the rear axle starts, facing +u. */
  start: Spot;
  /** Paint: for the wheels and the eye, not solid. */
  lines: Spot[][];
  /** Solid. */
  posts: Spot[];
  /** Solid edges: kerbs and walls. */
  kerbs: Spot[][];
  /** In the order they are to be reached. */
  places: Place[];
}

/** Room behind the bumper where a vehicle stands at a lane's end, m. */
const BEHIND = 0.4;
/** Radius of the S-lane: cars and smaller, then buses and lorries, m. */
const BEND = { light: 7.5, heavy: 11 };
const BEND_DEGREES = 135;
const ARC_STEP = 5;

type Parts = Omit<Ground, 'shape' | 'verified'>;
type Build = (vehicle: Vehicle, m: number) => Parts;

/** Two lanes joined by a bar. Forward up one, back through the bar, forward up the other, back again. */
const h: Build = (vehicle, m) => {
  const size = turning(vehicle);
  const lane = size.crankBody + m;
  const half = (2 * size.r + 1) / 2;
  const reach = vehicle.length + size.r + 1;
  const [outer, inner] = [half + lane / 2, half - lane / 2];
  const bottom = -reach + vehicle.rearOverhang + BEHIND;
  const top = reach - frontReach(vehicle) - BEHIND;
  const place = (u: 1 | -1, v: 1 | -1): Place => ({
    u: u * (reach - vehicle.length / 2 - 1),
    v: v * half,
    angle: 0,
    width: lane,
    length: vehicle.length + 2,
    stand: [u > 0 ? top : bottom, v * half],
  });
  const side = (v: 1 | -1): Spot[] => [
    [-reach, v * inner], [-lane / 2, v * inner], [-lane / 2, 0],
  ];
  const bar = (v: 1 | -1): Spot[] => [
    [reach, v * inner], [lane / 2, v * inner], [lane / 2, 0],
  ];
  return {
    start: [bottom, -half],
    lines: [-1, 1].flatMap((v) => [
      [[-reach, v * outer], [reach, v * outer]] as Spot[],
      side(v as 1 | -1),
      bar(v as 1 | -1),
    ]),
    posts: [-1, 1].flatMap((v): Spot[] => [
      [-reach, v * outer], [0, v * outer], [reach, v * outer],
      [-reach, v * inner], [reach, v * inner],
      [-lane / 2, v * inner], [lane / 2, v * inner],
    ]),
    kerbs: [],
    places: [place(1, -1), place(-1, 1), place(1, 1), place(-1, -1)],
  };
};

/** Line up with a gap in a wall, drive through, then back out as straight. */
const gate: Build = (vehicle, m) => {
  const gap = vehicle.width / 2 + m;
  const off = 1.2;
  const from = -(vehicle.length + 9);
  const past = vehicle.length / 2 + 2;
  const beyond = past + vehicle.length / 2 + 1;
  const back = from + vehicle.rearOverhang;
  const wide = gap + 2;
  return {
    start: [back, -off],
    lines: [[[from, -wide], [beyond, -wide]], [[from, wide], [beyond, wide]]],
    posts: [[0, -gap], [0, gap]],
    kerbs: [[[0, -gap], [0, -wide]], [[0, gap], [0, wide]]],
    places: [
      { u: past, v: 0, angle: 0, width: 2 * wide, length: vehicle.length + 1, stand: [past - vehicle.length / 2 + vehicle.rearOverhang, 0] },
      { u: back + vehicle.length / 2 - vehicle.rearOverhang, v: 0, angle: 0, width: 2 * wide, length: vehicle.length + 2, stand: [back, 0] },
    ],
  };
};

/** Two arcs that meet, each three eighths of a circle: left, then right. */
const sbend: Build = (vehicle, m) => {
  const size = turning(vehicle);
  const radius = vehicle.width > 2 ? BEND.heavy : BEND.light;
  const half = (size.ring(radius) + m) / 2;
  const sweep = radians(BEND_DEGREES);
  const lead = vehicle.length + 1;
  /** A point of the middle line and its heading, then moved `aside` to the right. */
  const at = (turned: number, second: boolean, aside: number): Spot => {
    const heading = second ? turned - sweep : -turned;
    const [u, v] = second
      ? [radius * Math.sin(sweep) + radius * (Math.sin(sweep) - Math.sin(sweep - turned)), -radius * (1 - Math.cos(sweep)) - radius * (Math.cos(sweep - turned) - Math.cos(sweep))]
      : [radius * Math.sin(turned), -radius * (1 - Math.cos(turned))];
    return [u - aside * Math.sin(heading), v + aside * Math.cos(heading)];
  };
  const end = at(sweep, true, 0);
  const edge = (aside: number): Spot[] => {
    const arc = (second: boolean) =>
      Array.from({ length: BEND_DEGREES / ARC_STEP + 1 }, (_, i) => at(radians(i * ARC_STEP), second, aside));
    return [[-lead, aside], ...arc(false), ...arc(true), [end[0] + lead, end[1] + aside]];
  };
  return {
    start: [-lead + vehicle.rearOverhang, 0],
    lines: [edge(-half), edge(half)],
    posts: [-half, half].flatMap((v): Spot[] => [[-lead, v], [end[0] + lead, end[1] + v]]),
    kerbs: [],
    places: [
      {
        u: end[0] + lead / 2, v: end[1], angle: 0, width: 2 * half, length: lead,
        stand: [end[0] + vehicle.rearOverhang, end[1]],
      },
    ],
  };
};

/** Back into a gap along a kerb on the left, between two standing vehicles shown by posts. */
const parallel: Build = (vehicle, m) => {
  const gap = Math.max(turning(vehicle).kerbGap + m, 1.5 * vehicle.length);
  const wide = vehicle.width + 0.8;
  const end = gap / 2 + vehicle.length;
  const lane = wide + 0.7 + vehicle.width / 2;
  return {
    start: [-end, lane],
    lines: [[[-gap / 2, wide], [gap / 2, wide]]],
    posts: [-gap / 2, gap / 2].flatMap((u): Spot[] => [[u, 0.3], [u, wide - 0.3]]),
    kerbs: [[[-end - 1, 0], [end + 1, 0]]],
    places: [{ u: 0, v: wide / 2, angle: 0, width: wide, length: gap, whole: true, stand: [-vehicle.length / 2 + vehicle.rearOverhang, wide / 2] }],
  };
};

/** Face the other way between two kerbs that are too close for a half turn. */
const turn: Build = (vehicle, m) => {
  const size = turning(vehicle);
  const wide = Math.max(vehicle.length + 1.5 + m, size.halfTurn - 1.5);
  const side = wide / 2;
  const lane = side - vehicle.width / 2 - 0.4;
  const end = 2 * vehicle.length + 2;
  return {
    start: [-vehicle.length, -lane],
    lines: [],
    posts: [],
    kerbs: [[[-end, -side], [end, -side]], [[-end, side], [end, side]]],
    places: [{ u: 0, v: side / 2, angle: 180, width: side, length: 2 * end, stand: [0, lane] }],
  };
};

/**
 * Back into a walled garage from a lane, then stay. The vehicle starts past the
 * bay, ready to back: full lock towards the bay, after 1 m, ends in its middle.
 */
const garage: Build = (vehicle, m) => {
  const bay = vehicle.width + 2 * m;
  const deep = vehicle.length + 0.7;
  const lane = turning(vehicle).aisle(bay) + m;
  const side = bay / 2;
  const radius = turning(vehicle).r + 0.05;
  /** Where the arc's centre lies across, inside the bay, so the inner side clears the post. */
  const centre = -Math.sqrt((radius - vehicle.width / 2 - 0.2) ** 2 - (radius - side) ** 2);
  const past = radius + 1;
  const end = Math.max(side + vehicle.length + 2, past + frontReach(vehicle) + BEHIND);
  return {
    start: [past, centre + radius],
    lines: [],
    posts: [[-side, 0], [side, 0]],
    kerbs: [
      [[-end, 0], [-side, 0], [-side, -deep], [side, -deep], [side, 0], [end, 0]],
      [[-end, lane], [end, lane]],
    ],
    places: [
      { u: 0, v: -deep / 2, angle: 90, width: bay, length: deep, whole: true, stand: [0, -deep + vehicle.rearOverhang + 0.2] },
      { u: side + vehicle.length, v: lane / 2, angle: 0, width: lane, length: vehicle.length + 2, stand: [side + vehicle.length / 2 + vehicle.rearOverhang, lane / 2] },
    ],
  };
};

const BUILD: Record<GroundShape, Build> = { h, gate, sbend, parallel, turn, garage, zigzag };

export function buildGround(shape: GroundShape, vehicle: Vehicle, m = SHAPES[shape].m): Ground {
  if (!(m >= 0)) throw new Error(`Ground ${shape}: ${m} m of room is smaller than the vehicle needs`);
  return { shape, verified: SHAPES[shape].verified, ...BUILD[shape](vehicle, m) };
}

/** A level's ground: its shape, and the road station its `u` 0 lies beside. */
export interface GroundRef {
  shape: GroundShape;
  piece: PieceId;
  s: number;
  m?: number;
  /** Swaps left and right, for the round without help. */
  mirror?: boolean;
  /** Said on reaching each place, in order. */
  hints?: string[];
}

export interface PlacedGround {
  layout: YardLayout;
  start: Pose;
  /** Each place as a bay of the road, and where to begin again from it. */
  places: { bay: Bay & { piece: PieceId; oneWay: true }; whole: boolean; stand: Pose }[];
}

/** Metres of floor past the outermost part, and between the road and the ground. */
const MARGIN = 1.5;
/** Firm edge of the road the grounds lie beside, m left of its centre. */
const ROAD_EDGE = 3.5;

export function placeGround(ref: GroundRef, vehicle: Vehicle): PlacedGround {
  const ground = buildGround(ref.shape, vehicle, ref.m);
  const way = ref.mirror ? -1 : 1;
  // Where the vehicle starts is part of the ground, with half its width either side.
  const [su, sv] = ground.start;
  const half = vehicle.width / 2;
  const all: Spot[] = [...ground.lines.flat(), ...ground.posts, ...ground.kerbs.flat(), [su, sv - half], [su, sv + half]];
  const us = all.map(([u]) => u);
  const vs = all.map(([, v]) => v * way);
  const t = -(ROAD_EDGE + MARGIN + Math.max(...vs));
  const on = ([u, v]: Spot): [number, number] => [ref.s + u, t + way * v];
  const [from, to] = [ref.s + Math.min(...us) - MARGIN, ref.s + Math.max(...us) + MARGIN];
  const far = t + Math.min(...vs) - MARGIN;
  const pose = (spot: Spot, angle: number): Pose => {
    const [s, across] = on(spot);
    return { piece: ref.piece, s, t: across, kmh: 0, angle: angle * way };
  };
  return {
    layout: {
      schema: 1,
      id: `ground-${ref.shape}`,
      piece: ref.piece,
      floor: [[from, 'left'], [to, 'left'], [to, far], [from, far]],
      bays: [],
      lines: ground.lines.map((points) => ({ kind: 'paint', points: points.map(on) })),
      posts: ground.posts.map(on),
      kerbs: ground.kerbs.map((points) => points.map(on)),
    },
    start: pose(ground.start, 0),
    places: ground.places.map((p, i) => {
      const [s, across] = on([p.u, p.v]);
      return {
        bay: { id: `${ref.shape}:${i}`, piece: ref.piece, s, t: across, angle: p.angle * way, width: p.width, length: p.length, oneWay: true },
        whole: !!p.whole,
        stand: pose(p.stand, p.angle),
      };
    }),
  };
}
