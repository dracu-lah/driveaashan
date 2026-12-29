/**
 * Signal, gate and rail lines: may the learner pass each one, and may a train
 * move. A train starts only while the learner stands behind the line, and stands
 * still while any part of the learner is between the lines.
 */
import { locate, pointOnPath, type Path, type PathPoint, type PathPosition } from '../path.ts';
import { pieceLength } from '../road/lane.ts';
import type { Actor } from '../traffic.ts';
import type { LampNow, LampState, LookTarget, PlayerState, TextKey } from '../types.ts';
import type { Lamps } from './lamps.ts';
import type { PlacedLine } from './lines.ts';

/** The rails are this far past a gate or rail line. Ours, as are all the numbers here. */
export const RAILS = 8;
/** Stood this far short of a rail line still counts. */
const SHORT = 6;
/** To stop at amber or at the warning: time to react, s, and gentle braking, m/s^2. */
const REACT = 1;
const BRAKE = 3.5;
/** A gate is spoken of from this far before its line, m. */
const GATE_NEAR = 18;
/** Stood this far short of a rail line, or less, one is told to move up to it. */
const WITHIN = 30;
/** Seconds to stand and check at a rail line with no `check`. */
const CHECK = 3;
/** Rail checks are good for this long after the learner moves off, s. */
const FRESH = 8;
/** No train is at the rails of a gate sooner than this after its warning began, s. */
const GATE_TRAIN = 20;
/** How far a train and the learner are kept apart, m. */
const CLEAR = 5;
/** From the middle of the track to the side of a train. */
const HALF_TRAIN = 1.5;
/** A track this near a line's place crosses the road there. */
const CROSSES = 12;
/** A junction that begins this far past a line is the one it guards, m. */
const MOUTH_WITHIN = 10;

export interface Learner {
  player: Readonly<PlayerState>;
  twoWheeler: boolean;
  time: number;
  /** Front and back of the vehicle on the pass path. */
  front: number;
  rear: number;
  lastLooks: Partial<Record<LookTarget, number>>;
}

/** `forward`: stopped too far short of a rail line. `train`: checked, but a train is coming. */
type Wanted = 'handbrake' | 'leftShoulder' | 'rightShoulder' | 'forward' | 'train';

interface AtGate {
  open: boolean;
  want: Exclude<Wanted, 'forward' | 'train'> | 'brake' | null;
}

export interface Crossings {
  reset(): void;
  step(learner: Learner): void;
  /** By `Town.lines` index. A stop or give way line is always open here: rules and traffic judge it. */
  open(line: number): boolean;
  /** The junction this line guards turns left: after a full stop, going on there is not judged. */
  turnsLeft(line: number): boolean;
  /** A gate whose train is told to come and has not passed stays shut. */
  holds(lamp: string): boolean;
  /** Whether a train may move this step. */
  mayRoll(train: Actor): boolean;
  /** The learner has run a line while its train is under way: rewind at once, well before the rails. */
  urgent(): boolean;
  /** A train is on its way over this line's crossing. */
  trainAt(line: number): boolean;
  /** What to tell the learner about the rail check, if this step changed it. */
  said(): TextKey | null;
  /** What the check still needs from a learner standing at a rail line, null if nothing. */
  wants(): Wanted | null;
  /** The gate the learner is nearly at: shut against them, or open again after it was. */
  atGate(): AtGate | null;
  stateOf(lamp: string): LampState | undefined;
}

const isOpen = (state: LampState): boolean => state === 'green' || state === 'open';
const rails = ({ line }: PlacedLine): boolean => line.kind === 'gate' || line.kind === 'rail';

export function createCrossings(
  path: Path,
  lines: readonly PlacedLine[],
  lamps: Lamps,
  tracks: Readonly<Record<string, Path>>,
  actors: () => readonly Actor[],
): Crossings {
  const point: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };
  /** For each line and track, how far along the track its rails are, or NaN. */
  const crossAt = lines.map(({ line, u }) => {
    const found = new Map<string, number>();
    if (line.kind !== 'gate' && line.kind !== 'rail') return found;
    const { x, z } = pointOnPath(path, u + RAILS, 0, point);
    for (const [name, track] of Object.entries(tracks)) {
      const where: PathPosition = { u: 0, t: 0, s: 0, pathIndex: 0, roadIndex: -1 };
      locate(track, x, z, where);
      if (Math.abs(where.t) < CROSSES) found.set(name, where.u);
    }
    return found;
  });
  const left = lines.map(({ u, clearU }) => {
    const turn = path.pieces.find(
      (p) => p.road.junction && p.start + pieceLength(p.road) > u && p.start < Math.max(clearU, u + MOUTH_WITHIN));
    return !!turn && turn.road.curvature[Math.floor(turn.road.curvature.length / 2)]! < -0.02;
  });
  /** `excused`: until this time driving on is not judged, -1 if it is. `ready`: since when, NaN if not; `still`: when last stood since. */
  /** `opened`: since when a gate that was shut against the learner is open, -1 while shut. */
  const blank = () => ({ excused: -1, was: true, standing: NaN, looked: NaN, ready: NaN, still: NaN, opened: NaN, short: false, train: false });
  let held = lines.map(blank);
  let learner: Learner | undefined;
  let word: TextKey | null = null;
  let wanted: Wanted | null = null;
  let gate: AtGate | null = null;

  const lampOf = (id: string | undefined): LampNow | undefined => lamps.now.find((lamp) => lamp.id === id);
  const trainsAt = (i: number) =>
    actors().filter((actor) => actor.spec.type === 'train' && crossAt[i]!.has(actor.spec.track!));
  const started = (train: Actor): boolean => train.u > train.homeU;
  const past = (i: number, train: Actor): boolean =>
    train.gone || train.u - train.shape.rear > crossAt[i]!.get(train.spec.track!)! + CLEAR;
  const underWay = (i: number): boolean => trainsAt(i).some((train) => started(train) && !past(i, train));

  function open(i: number): boolean {
    const { line } = lines[i]!;
    if (line.kind === 'rail') return !Number.isNaN(held[i]!.ready) && !underWay(i);
    if (line.kind !== 'signal' && line.kind !== 'gate') return true;
    const lamp = lampOf(line.lamp);
    return (!lamp || isOpen(lamp.state) || held[i]!.excused >= 0) && !underWay(i);
  }

  return {
    reset() {
      held = lines.map(blank);
      learner = undefined;
      word = null;
      wanted = null;
      gate = null;
    },
    step(now) {
      learner = now;
      const { player, time, front, lastLooks } = now;
      const speed = Math.abs(player.speed);
      word = null;
      wanted = null;
      gate = null;
      lines.forEach(({ line, u }, i) => {
        const state = held[i]!;
        const lamp = lampOf(line.lamp);
        if (lamp) {
          const isNow = isOpen(lamp.state);
          // No room to stop when it turned: driving on is not judged, until the
          // learner stops after all or has had the time to reach the line.
          if (isNow) state.excused = -1;
          else if (state.was && front <= u && u - front < speed * REACT + speed ** 2 / (2 * BRAKE)) {
            state.excused = time + (2 * (u - front)) / speed + 0.5;
          } else if (front <= u && (speed < 0.05 || time > state.excused)) state.excused = -1;
          state.was = isNow;
        }
        if (line.kind === 'gate' && front <= u && u - front < GATE_NEAR) {
          const hand = !now.twoWheeler && player.handbrake;
          if (!open(i)) {
            state.opened = -1;
            gate = { open: false, want: speed >= 0.05 ? 'brake' : now.twoWheeler || hand ? null : 'handbrake' };
          } else if (!Number.isNaN(state.opened)) {
            if (state.opened < 0) state.opened = time;
            const since = (look: LookTarget) => (lastLooks[look] ?? -1) >= state.opened;
            const look = !since('leftShoulder') ? 'leftShoulder' : !since('rightShoulder') ? 'rightShoulder' : null;
            gate = { open: true, want: look ?? (hand ? 'handbrake' : null) };
          }
        }
        if (line.kind !== 'rail') return;
        if (!Number.isNaN(state.ready) && speed < 0.05) state.still = time;
        if (front < u - SHORT || time - state.still > FRESH) {
          if (!Number.isNaN(state.ready) && front <= u) word = 'town.check_again';
          Object.assign(state, { standing: NaN, looked: NaN, ready: NaN, still: NaN });
        }
        state.short = front < u - SHORT && u - front < WITHIN && (state.short || speed < 0.05);
        if (state.short) wanted = 'forward';
        if (!Number.isNaN(state.ready)) {
          if (front > u) return;
          if (underWay(i)) {
            wanted = 'train';
            state.train = true;
          } else if (state.train) {
            state.train = false;
            word = 'town.checked';
          }
          return;
        }
        const there = speed < 0.05 && front >= u - SHORT && front <= u;
        const stands = there && (now.twoWheeler ? player.footDown : player.handbrake);
        if (!stands) {
          if (there && !now.twoWheeler) wanted = 'handbrake';
          state.standing = state.looked = NaN;
          return;
        }
        if (Number.isNaN(state.standing)) state.standing = time;
        // A mirror does not show up the track.
        const since = (look: LookTarget) => (lastLooks[look] ?? -1) >= state.standing;
        if (Number.isNaN(state.looked) && since('leftShoulder') && since('rightShoulder')) state.looked = time;
        if (Number.isNaN(state.looked)) wanted = since('leftShoulder') ? 'rightShoulder' : 'leftShoulder';
        if (time - state.looked >= (line.check ?? CHECK)) {
          state.ready = state.still = time;
          if (!underWay(i)) word = 'town.checked';
        }
      });
    },
    open,
    turnsLeft: (i) => lines[i]!.line.kind === 'signal' && left[i]!,
    holds: (id) => lines.some(({ line }, i) => line.lamp === id && trainsAt(i).some((train) => train.sent && !past(i, train))),
    mayRoll(train) {
      if (!learner) return false;
      const { front, rear, time, player } = learner;
      if (lines.some((line) => rails(line) && front > line.u && rear < line.u + RAILS + CLEAR + HALF_TRAIN)) return false;
      if (started(train)) return true;
      if (Math.abs(player.speed) >= 0.05) return false;
      return lines.every(({ line }, i) => {
        const cross = crossAt[i]!.get(train.spec.track!);
        if (cross === undefined || line.kind !== 'gate') return true;
        const lamp = lampOf(line.lamp);
        const toRails = (cross - train.u - train.shape.front) / train.cruise;
        return !lamp || (lamp.state === 'shut' && time - lamps.startedAt(lamp.id) + toRails >= GATE_TRAIN);
      });
    },
    urgent() {
      if (!learner) return false;
      const { front, rear } = learner;
      return lines.some(({ line, u }, i) =>
        (line.kind === 'gate' || line.kind === 'rail') && front > u && rear < u + RAILS && underWay(i));
    },
    trainAt: underWay,
    said: () => word,
    wants: () => wanted,
    atGate: () => gate,
    stateOf: (id) => lampOf(id)?.state,
  };
}
