/**
 * Traffic on another road: each track is a path of its own. A road user on it is
 * stepped and placed along it, sees the learner projected onto it, and is put
 * back on the learner's path for the old rules when it is on that road.
 */
import { createPath, locate, pointOnPath, widthsOnPath, type Path, type PathPoint, type PathPosition } from '../path.ts';
import type { Widths } from '../road/surface.ts';
import type { RuleActor } from '../rules/base.ts';
import type { Actor, ActorContext, Ahead } from '../traffic.ts';
import type { ActorSpec, Pass, PieceId, Road, World } from '../types.ts';
import { junctionsOn } from './box.ts';

export interface Tracks {
  /** By `Pass.tracks` name. */
  readonly paths: Readonly<Record<string, Path>>;
  /** What this road user is stepped and placed with; `base` is the learner's path. */
  contextOf(spec: ActorSpec, base: ActorContext): ActorContext;
  /** The learner as this road user sees it, on its own path. */
  aheadOf(spec: ActorSpec, ahead: Ahead): Ahead;
  /** Puts a track vehicle on the learner's path for the rules: `u`, `t`, `heading`, `present`. */
  place(actor: Actor, seen: RuleActor): void;
  /** Forgets where things were last found, for a restart. */
  reset(): void;
}

/** The learner within this many seconds of a junction, and this many metres of its middle, is coming. */
const COMING = 4;
const BOX = 9;
/** Within 60 degrees of the learner's road, a track vehicle counts for the old rules. */
const ALONG = 0.5;

const where: PathPosition = { u: 0, t: 0, s: 0, pathIndex: 0, roadIndex: -1 };
const point: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };
const widths: Widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };

type Found = { u: number; t: number; heading: number; past: number };

/** Where one point was last found on one path, so that the next search starts there. */
const slot = (): PathPosition => ({ u: 0, t: 0, s: 0, pathIndex: -1, roadIndex: -1 });

/**
 * The nearest place on a path, and how far off it the point is past the path's
 * ends. The first search looks at every piece; a later one starts at `last`.
 */
function nearest(path: Path, x: number, z: number, last: PathPosition): Found {
  if (last.pathIndex < 0) {
    let least = Infinity;
    path.pieces.forEach((_, index) => {
      where.pathIndex = index;
      where.roadIndex = -1;
      locate(path, x, z, where);
      pointOnPath(path, where.u, where.t, point);
      const far = Math.hypot(Math.hypot(x - point.x, z - point.z), where.t);
      if (far >= least) return;
      least = far;
      Object.assign(last, where);
    });
  } else locate(path, x, z, last);
  pointOnPath(path, last.u, last.t, point);
  return { u: last.u, t: last.t, heading: point.heading, past: Math.hypot(x - point.x, z - point.z) };
}

export function createTracks(
  roads: Record<PieceId, Road>,
  pass: Pass,
  path: Path,
  world: World,
  actors: () => readonly Actor[],
): Tracks {
  const paths = Object.fromEntries(Object.entries(pass.tracks ?? {}).map(([name, refs]) => [name, createPath(roads, refs)]));
  const middles = junctionsOn(path).map(({ outline }) => ({
    x: outline.reduce((sum, [x]) => sum + x, 0) / outline.length,
    z: outline.reduce((sum, [, z]) => sum + z, 0) / outline.length,
  }));
  const contexts = new Map<string, ActorContext>();
  const seenFrom = new Map<string, { time: number; u: number; heading: number; ahead: Ahead }>();

  /** The learner's middle and corners on each track, and each road user on the learner's path. */
  const learnerAt = new Map<Path, PathPosition[]>();
  const actorAt = new Map<Actor, PathPosition>();

  /** The learner's outline on a track: where it is along it and across it. */
  function project(track: Path, ahead: Ahead): Ahead {
    let slots = learnerAt.get(track);
    if (!slots) learnerAt.set(track, (slots = [slot(), slot(), slot(), slot(), slot()]));
    const { middle, heading, front, rear, halfWidth } = ahead;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const centre = nearest(track, middle.x, middle.z, slots[0]!);
    let low = centre.u;
    let high = centre.u;
    let left = centre.t;
    let right = centre.t;
    const corners = [[-halfWidth, front], [halfWidth, front], [halfWidth, -rear], [-halfWidth, -rear]] as const;
    for (const [i, [side, forward]] of corners.entries()) {
      const corner = nearest(track, middle.x + side * cos + forward * sin, middle.z + side * sin - forward * cos, slots[i + 1]!);
      low = Math.min(low, corner.u);
      high = Math.max(high, corner.u);
      left = Math.min(left, corner.t);
      right = Math.max(right, corner.t);
    }
    const speed = world.player.speed;
    const coming = middles.some(({ x, z }) => Math.hypot(x - middle.x, z - middle.z) < BOX + Math.abs(speed) * COMING);
    return {
      ...ahead,
      u: centre.u,
      t: (left + right) / 2,
      front: high - centre.u,
      rear: centre.u - low,
      halfWidth: (right - left) / 2,
      along: speed * Math.cos(heading - centre.heading),
      coming,
    };
  }

  return {
    paths,
    reset() {
      learnerAt.clear();
      actorAt.clear();
      seenFrom.clear();
    },
    contextOf(spec, base) {
      if (spec.track === undefined) return base;
      let found = contexts.get(spec.track);
      if (!found) contexts.set(spec.track, (found = { ...base, path: paths[spec.track]!, lineU: NaN, exitU: NaN, others: actors }));
      return found;
    },
    aheadOf(spec, ahead) {
      if (spec.track === undefined) return ahead;
      const found = seenFrom.get(spec.track);
      // Asked several times a step.
      if (found && found.time === ahead.time && found.u === ahead.u && found.heading === ahead.heading) return found.ahead;
      const made = { time: ahead.time, u: ahead.u, heading: ahead.heading, ahead: project(paths[spec.track]!, ahead) };
      seenFrom.set(spec.track, made);
      return made.ahead;
    },
    place(actor, seen) {
      if (actor.spec.track === undefined) return;
      const { state } = actor;
      let last = actorAt.get(actor);
      if (!last) actorAt.set(actor, (last = slot()));
      const found = nearest(path, state.x, state.z, last);
      const facing = Math.cos(state.heading - found.heading);
      widthsOnPath(path, found.u, widths);
      const onRoad = found.past < 0.5 && found.t > -widths.left - 0.5 && found.t < widths.right + 0.5;
      seen.u = found.u;
      seen.t = found.t;
      seen.heading = facing > ALONG ? 'same' : facing < -ALONG ? 'oncoming' : 'crossing';
      seen.present &&= onRoad && Math.abs(facing) > ALONG;
    },
  };
}
