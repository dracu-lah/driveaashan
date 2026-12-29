/** Stop, give way, signal, gate and rail lines, and the one answer to "may I go now?". */
import { pathU, pointOnPath, type Path, type PathPoint } from '../path.ts';
import { crossed } from '../rules/base.ts';
import type { Actor } from '../traffic.ts';
import type { Line } from '../types.ts';
import type { Sim } from '../world.ts';
import { inOutline, junctionsOn } from './box.ts';

export interface PlacedLine {
  line: Line;
  /** On the learner's path. */
  u: number;
  /** Where the danger area ends, `u` if the line has no `clear`. */
  clearU: number;
}

/** One who goes first and reaches the junction within this many seconds is waited for. */
const SOON = 6;
/** This near the middle of a junction, it is in it. */
const INSIDE = 10;
/** Slower than this, m/s, it stands. */
const STOPPED = 0.2;
/** With no line painted, one waits this far into the turn piece. */
const MOUTH_WAIT = 5.8;
/** Room a vehicle needs past a junction or the rails, m. */
const ROOM = 6;
/** Behind the one in front by less than this, m, a standing vehicle is in its queue. */
const QUEUED = 4;

export function placeLines(path: Path, lines: Line[] = []): PlacedLine[] {
  return lines.map((line) => {
    const u = pathU(path, line.at.piece, line.at.s);
    return { line, u, clearU: line.clear ? pathU(path, line.clear.piece, line.clear.s) : u };
  });
}

/** True if the front has just passed the mouth of a junction: once a junction, whatever its turn pieces. */
export function crossedMouth(path: Path, before: number, now: number): boolean {
  return path.pieces.some((piece, i) => {
    const { junction } = piece.road;
    const u = piece.start + MOUTH_WAIT;
    return !!junction && path.pieces[i - 1]?.road.junction !== junction && crossed(before, now, u);
  });
}

/** The front of the queue a standing road user is in; itself with nobody just ahead. */
function queueHead(actor: Actor, actors: readonly Actor[]): Actor {
  const front = actor.u + actor.shape.front;
  const next = actors.find(
    (other) =>
      other !== actor && !other.gone && other.spec.track === actor.spec.track && other.u > actor.u &&
      other.u - other.shape.rear - front < QUEUED,
  );
  return next ? queueHead(next, actors) : actor;
}

/** Where a careful driver waits: the first line, else the mouth of the first junction. */
export function waitLine(path: Path, lines: readonly PlacedLine[]): PlacedLine | undefined {
  if (lines[0]) return lines[0];
  const turn = path.pieces.find((p) => p.road.junction);
  if (!turn) return undefined;
  const u = turn.start + MOUTH_WAIT;
  return { line: { id: 'mouth', kind: 'giveWay', at: { piece: turn.road.id, s: MOUTH_WAIT } }, u, clearU: u };
}

/** Round an island the road users circle: nearer to the middle than this, m, one is on the ring. */
const RING = 14;
/** One that has passed the place of joining by less than this angle still fills it. */
const FILLS = 0.35;
const join: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };

/** A turn piece with its island against its right edge: the ring of a roundabout. */
export const onRing = ({ road }: Path['pieces'][number]): boolean => !!road.junction && road.right[0] === 0 && road.right.at(-1) === 0;

const middleOf = (outline: [number, number][]) => ({
  x: outline.reduce((sum, [at]) => sum + at, 0) / outline.length,
  z: outline.reduce((sum, [, at]) => sum + at, 0) / outline.length,
});

/**
 * At a roundabout nobody heads for the middle: what counts is how far round each
 * one who goes first still is from where the learner joins.
 */
function ringClear(sim: Sim, ring: Path['pieces'][number]): boolean {
  const { path, actors } = sim.town;
  const { x, z } = middleOf(ring.road.junction!.outline);
  const bearing = (at: { x: number; z: number }) => Math.atan2(at.x - x, z - at.z);
  pointOnPath(path, ring.start, -2.5, join);
  const radius = Math.hypot(join.x - x, join.z - z);
  return actors.every((actor) => {
    const { state, spec } = actor;
    if (spec.order !== 'first' || actor.gone || (spec.parkedAt && !actor.sent)) return true;
    if (actor.sent && state.speed < STOPPED && queueHead(actor, actors).state.speed < STOPPED) return true;
    const far = Math.hypot(state.x - x, state.z - z);
    // Out on an arm and heading away.
    if (far > RING && (state.x - x) * Math.sin(state.heading) - (state.z - z) * Math.cos(state.heading) > 0) return true;
    const arc = (bearing(join) - bearing(state) + 4 * Math.PI) % (2 * Math.PI);
    const left = arc * radius + Math.max(0, far - RING);
    return arc < 2 * Math.PI - FILLS && left / Math.max(state.speed, actor.cruise) > SOON;
  });
}

/** For the careful driver, the hints and "Drive it with help": nobody who goes first is near or coming. */
export function mayGo(sim: Sim, line: PlacedLine): boolean {
  const { path, actors, lines, crossings } = sim.town;
  const { kind } = line.line;
  if (kind === 'signal' || kind === 'gate' || kind === 'rail') {
    const at = lines.indexOf(line);
    if (at >= 0 && !crossings.open(at)) return false;
    // Someone stands where the learner would have to stop: in the junction, or just past it.
    const full = actors.some(({ spec, state, u, shape, gone }) => {
      if (gone || spec.type === 'train') return false;
      if (spec.track === undefined) return state.speed < STOPPED && u + shape.front > line.u && u - shape.rear < line.clearU + ROOM;
      return kind === 'signal' && junctionsOn(path).some(({ outline }) => inOutline(outline, state.x, state.z));
    });
    if (full) return false;
  }
  const ring = path.pieces.find(onRing);
  if (ring) return ringClear(sim, ring);
  return junctionsOn(path).every(({ outline }) => {
    const x = outline.reduce((sum, [at]) => sum + at, 0) / outline.length;
    const z = outline.reduce((sum, [, at]) => sum + at, 0) / outline.length;
    return actors.every((actor) => {
      const { state, spec } = actor;
      if (spec.order !== 'first' || actor.gone || (spec.parkedAt && !actor.sent)) return true;
      // One that has stopped is waiting for the learner: waiting for it back would never end.
      // In a queue it moves off with the one at the front, so that one decides.
      if (actor.sent && state.speed < STOPPED && queueHead(actor, actors).state.speed < STOPPED) return true;
      const dx = x - state.x;
      const dz = z - state.z;
      const far = Math.hypot(dx, dz);
      const coming = dx * Math.sin(state.heading) - dz * Math.cos(state.heading) > 0;
      return !coming ? far > INSIDE / 2 : far > INSIDE && far / actor.cruise > SOON;
    });
  });
}
