/** What a road user is: its shapes, its placing on the path and the room around it. */
import { placeFootprint, type Footprint } from '../contact.ts';
import { pathU, pieceIndexAt, pointOnPath, stationOnPath, widthsOnPath, type Path, type PathPoint } from '../path.ts';
import { pieceLength } from '../road/lane.ts';
import type { Widths } from '../road/surface.ts';
import { isPassenger, kerbT, type DoorPlace } from '../stops.ts';
import { lineClear, SIGHT_MAX, TARGET_HEIGHT, type Blocking } from '../sight.ts';
import type { ActorSpec, ActorState, ActorType, Door, LampState, LevelDefaults, LookState, Point2 } from '../types.ts';

const WALK = 4 / 3.6;
/** Room kept between sides when passing: long bodies bulge into it on a bend. */
export const CLEAR = 0.4;

interface ActorShape {
  /** Reference point to the front and to the back. */
  front: number;
  rear: number;
  width: number;
}

export const ACTOR_SHAPES: Record<ActorType, ActorShape> = {
  car: { front: 3, rear: 0.6, width: 1.55 },
  scooter: { front: 1.4, rear: 0.4, width: 0.7 },
  auto: { front: 2.1, rear: 0.5, width: 1.3 },
  cycle: { front: 1.3, rear: 0.4, width: 0.5 },
  lorry: { front: 5, rear: 1.5, width: 2.3 },
  bus: { front: 7, rear: 2.5, width: 2.5 },
  walker: { front: 0.25, rear: 0.25, width: 0.5 },
  animal: { front: 0.8, rear: 0.4, width: 0.6 },
  train: { front: 20, rear: 20, width: 3 },
};

export interface Actor {
  /** Lane position it started at. */
  home: number;
  /** It has been past the player once. */
  overtook: boolean;
  state: ActorState;
  spec: ActorSpec;
  shape: ActorShape;
  /** `ActorSpec.angle`, which a car that backs out turns to 0. */
  angle: number | undefined;
  footprint: Footprint;
  polygon: Point2[];
  u: number;
  t: number;
  /** 1 drives with the player, -1 toward them. */
  dir: 1 | -1;
  cruise: number;
  /** `u` it started at. */
  homeU: number;
  /** A passenger who has got down. */
  got: boolean;
  /** Player `u` at which it is released; NaN if not tied. */
  meetU: number;
  sent: boolean;
  gone: boolean;
  /** Seconds the player has stood still while this one is in view. */
  waited: number;
  replyAt: number;
  hornUntil: number;
  /** It started behind the player, driving the same way. */
  behind: boolean;
  flashed: boolean;
  honked: boolean;
  /** A follower that has started to make room, how far it has backed and paused. */
  making: boolean;
  backed: number;
  paused: number;
  /** A crossing walker moves toward this side: 1 right, -1 left. */
  across: 1 | -1;
  /** On a track: the braking the learner asks of it this step, m/s^2. */
  braking: number;
}

/** What traffic needs to know about the player each step. */
export interface Ahead {
  u: number;
  t: number;
  front: number;
  rear: number;
  halfWidth: number;
  stopped: boolean;
  eye: PathPoint;
  /** Farthest `u` of road in view. */
  seenTo: number;
  time: number;
  /** Seconds with R selected, and whether the player has looked behind for it. */
  reverseFor: number;
  lookedBack: boolean;
  stoppedFor: number;
  door: Door;
  /** Where passengers get on and off the player's vehicle. */
  stop: DoorPlace;
  /** The player's reference point, heading and looks. */
  middle: Point2;
  heading: number;
  looks: LookState;
  /** As a track sees the learner: speed along it, and whether they are at or near a junction. */
  along?: number;
  coming?: boolean;
}

export interface ActorContext {
  path: Path;
  blocking: Blocking;
  defaults: LevelDefaults;
  /** `u` of the bend line and exit, or NaN. */
  lineU: number;
  exitU: number;
  /** False hides a road user that nothing else hides, as one without lights at night. */
  inView?(actor: Actor): boolean;
  /** On a track: every road user, to keep behind the one in front. */
  others?(): readonly Actor[];
  /** Whether a train may move this step. */
  mayRoll?(train: Actor): boolean;
  lampState?(lamp: string): LampState | undefined;
}

const point: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };
export const widths: Widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };

/** The `t` of a walker at the edge of the named side. */
function sideT(context: ActorContext, side: NonNullable<ActorSpec['side']>, u: number): number {
  const { path, lineU, exitU } = context;
  let sign = side === 'right' ? 1 : -1;
  if (side === 'bendInside' || side === 'bendOutside') {
    const from = pointOnPath(path, lineU, 0, point).heading;
    const inside = pointOnPath(path, exitU, 0, point).heading >= from ? 1 : -1;
    sign = side === 'bendInside' ? inside : -inside;
  }
  widthsOnPath(path, u, widths);
  return sign * ((sign > 0 ? widths.right : widths.left) - 0.35);
}

/** `u` of `parkedAt`, whose `s` is measured in its own `rev`. */
function parkedU(context: ActorContext, spec: ActorSpec): number {
  const { piece, s, rev = false } = spec.parkedAt!;
  const on = context.path.pieces.find((p) => p.road.id === piece)!;
  return pathU(context.path, piece, on.rev === rev ? s : pieceLength(on.road) - s);
}

export function createActor(spec: ActorSpec, context: ActorContext, playerStartU: number): Actor {
  const shape = ACTOR_SHAPES[spec.type];
  const half = shape.width / 2;
  const crossing = spec.heading === 'crossing';
  const dir = spec.heading === 'oncoming' ? -1 : 1;
  const walks = spec.type === 'walker' || spec.type === 'animal';
  const meetU = spec.meetAt ? context.lineU - spec.meetAt.playerToBend : NaN;
  const u = spec.parkedAt ? parkedU(context, spec) : Number.isNaN(meetU) ? playerStartU + SIGHT_MAX : meetU + 30;
  const passenger = isPassenger(spec.after);
  const t = passenger ? kerbT(context, u) : spec.side || crossing ? sideT(context, spec.side ?? 'left', u) : dir * (spec.t ?? -0.75);
  const kmh = spec.speedKmh ?? (walks ? WALK * 3.6 : context.defaults.otherSpeedKmh);
  const footprint: Footprint = [
    [-half, shape.front],
    [half, shape.front],
    [half, -shape.rear],
    [-half, -shape.rear],
  ];
  return {
    state: {
      id: spec.id,
      type: spec.type,
      piece: '',
      s: 0,
      t: 0,
      x: 0,
      y: 0,
      z: 0,
      heading: 0,
      speed: spec.parkedAt ? 0 : kmh / 3.6,
      phase: Number.isNaN(meetU) ? 'waiting' : 'tied',
      after: spec.after,
      visible: false,
      seenAt: -1,
      horn: false,
      indicator: 'off',
      waving: false,
      served: false,
    },
    spec,
    shape,
    angle: spec.angle,
    footprint,
    polygon: footprint.map(() => ({ x: 0, z: 0 })),
    u,
    t,
    home: t,
    homeU: u,
    got: false,
    overtook: false,
    dir,
    cruise: kmh / 3.6,
    meetU,
    sent: false,
    gone: spec.after === 'alight',
    waited: 0,
    replyAt: Infinity,
    hornUntil: -1,
    behind: spec.track === undefined && dir > 0 && u < playerStartU,
    flashed: false,
    honked: false,
    making: false,
    backed: 0,
    paused: 0,
    across: t > 0 ? -1 : 1,
    braking: 0,
  };
}

/** Writes the public state from `u` and `t`. */
export function placeActor(actor: Actor, path: Path): void {
  const { state } = actor;
  pointOnPath(path, actor.u, actor.t, point);
  const piece = path.pieces[pieceIndexAt(path, actor.u)];
  const s = stationOnPath(path, actor.u);
  state.piece = piece.road.id;
  state.rev = actor.dir > 0 ? piece.rev : !piece.rev;
  state.s = actor.dir > 0 ? s : pieceLength(piece.road) - s;
  state.t = actor.dir * actor.t;
  state.x = point.x;
  state.y = point.y;
  state.z = point.z;
  const turn = actor.spec.heading === 'crossing' ? (actor.across * Math.PI) / 2 : actor.dir > 0 ? 0 : Math.PI;
  state.heading = point.heading + turn;
  const { angle } = actor;
  if (angle !== undefined) {
    // Parked at an angle, `s` and `t` are its middle.
    state.heading += (angle * Math.PI) / 180;
    const back = (actor.shape.front - actor.shape.rear) / 2;
    state.x -= back * Math.sin(state.heading);
    state.z += back * Math.cos(state.heading);
  }
  placeFootprint(actor.footprint, state.x, state.z, state.heading, actor.polygon);
}

export function actorSeen(actor: Actor, blocking: Blocking, eye: PathPoint): boolean {
  return !actor.gone && bodySeen(actor.polygon, actor.state.y, blocking, eye);
}

/** True if any corner or the middle of a body standing at height `ground`, 1 m up, can be seen from the eye. */
export function bodySeen(p: readonly { x: number; z: number }[], ground: number, blocking: Blocking, eye: PathPoint): boolean {
  const y = ground + TARGET_HEIGHT;
  for (let i = -1; i < p.length; i++) {
    const x = i < 0 ? (p[0].x + p[2].x) / 2 : p[i].x;
    const z = i < 0 ? (p[0].z + p[2].z) / 2 : p[i].z;
    if ((x - eye.x) ** 2 + (z - eye.z) ** 2 <= SIGHT_MAX ** 2 && lineClear(blocking, eye, x, y, z)) return true;
  }
  return false;
}

export function putAt(actor: Actor, context: ActorContext, u: number): void {
  actor.u = u;
  if (actor.spec.side || actor.spec.heading === 'crossing') actor.t = sideT(context, actor.spec.side ?? 'left', u);
  placeActor(actor, context.path);
}

/** Longitudinal room between the two, negative when they overlap. */
export function gapTo(actor: Actor, ahead: Ahead, u = actor.u): number {
  const low = u - (actor.dir > 0 ? actor.shape.rear : actor.shape.front);
  const high = u + (actor.dir > 0 ? actor.shape.front : actor.shape.rear);
  return Math.max(low - (ahead.u + ahead.front), ahead.u - ahead.rear - high);
}

export function sidesClear(actor: Actor, ahead: Ahead): boolean {
  return Math.abs(actor.t - ahead.t) - actor.shape.width / 2 - ahead.halfWidth >= CLEAR;
}

/** True once the player has driven past it, it has overtaken from behind, or it has left the road. */
export function clearOf(actor: Actor, ahead: Ahead): boolean {
  // On a track it goes first or waits: it is clear once it has driven past.
  if (actor.spec.track !== undefined) return actor.gone || actor.u - actor.shape.rear > ahead.u + ahead.front;
  if (actor.behind) return actor.gone || actor.u - actor.shape.rear > ahead.u + ahead.front;
  const high = actor.u + (actor.dir > 0 ? actor.shape.front : actor.shape.rear);
  return actor.gone || high < ahead.u - ahead.rear;
}
