/**
 * "See it again": the recording just before the mistake, from the driver's own
 * seat or from the other road user's. In the own seat it names the visible clue
 * for the right foot; in the other seat the player taps when the other could
 * first see them.
 */
import { placeFootprint } from '../sim/contact.ts';
import { createFrame, type Recorder } from '../sim/recorder.ts';
import { bodySeen } from '../sim/traffic.ts';
import type { ActorType, Mistake, Point2, TextKey } from '../sim/types.ts';
import { footprintOf } from '../sim/vehicle/shape.ts';
import type { Sim } from '../sim/world.ts';

/** How far before the mistake it begins, seconds; a clue or first sight earlier than that moves it back. */
const LEAD = 3;
const MOST = 10;
/** Shown before the first clue or first sight. */
const BEFORE = 1;
/** Over the speed that stops in the view by this much is too fast, m/s. */
const OVER = 0.3;
/** A road user further than this at the mistake has no seat worth taking, metres. */
const NEAR = 80;

/** The eye of each road user: metres ahead of its reference point and above the road. An animal has no seat. */
export const SEATS: Partial<Record<ActorType, { ahead: number; height: number }>> = {
  car: { ahead: 1.3, height: 1.2 },
  auto: { ahead: 1.5, height: 1.4 },
  scooter: { ahead: 0.5, height: 1.45 },
  cycle: { ahead: 0.5, height: 1.5 },
  lorry: { ahead: 4.3, height: 2.6 },
  bus: { ahead: 6.3, height: 2.5 },
  walker: { ahead: 0, height: 1.55 },
};

export interface ReplayView {
  /** There is another road user whose seat can be taken. */
  seatOffered: boolean;
  /** In that seat now. */
  seated: boolean;
  /** Running; false once the end is on screen. */
  playing: boolean;
  /** Still pictures in place of movement. */
  still: boolean;
  line: TextKey | null;
  /** The right foot's mark in the own seat. */
  foot?: 'lift' | 'brake';
  /** When the other could first see the player, and when the player tapped: shares of the replay. */
  marks?: { first?: number; tap?: number };
}

export function createReplay(run: Sim, recorder: Recorder, mistake: Mistake, still: boolean) {
  const { world, blocking } = run;
  const frame = createFrame();
  const end = recorder.length - 1;
  const indexAt = (time: number): number => {
    let i = end;
    while (i > 0 && recorder.read(i - 1, frame).time >= time) i--;
    return i;
  };
  const earliest = indexAt(mistake.beganAt - MOST);
  const usual = indexAt(mistake.beganAt - LEAD);
  const lead = (at: number): number => Math.max(earliest, Math.min(usual, at - BEFORE * 60));

  recorder.read(end, frame);
  let other = -1;
  let least = NEAR;
  for (let i = 0; i < frame.actorCount; i++) {
    const apart = Math.hypot(frame.actors[i]!.x - frame.player.x, frame.actors[i]!.z - frame.player.z);
    if (apart < least && SEATS[world.actors[i]!.type]) [other, least] = [i, apart];
  }

  /** Metres in front of the player in the frame last read; negative behind. */
  const aheadOf = (a: Point2): number =>
    (a.x - frame.player.x) * Math.sin(frame.player.heading) - (a.z - frame.player.z) * Math.cos(frame.player.heading);

  // What to look for where no foot is at fault: something hit beside or behind, or a long vehicle's size.
  let clue: TextKey | null = null;
  if (mistake.rule === 'contact' && other >= 0) {
    recorder.read(end, frame);
    if (aheadOf(frame.actors[other]!) <= 0) clue = 'rewind.clue_side';
    else if (world.vehicle.family === 'heavy') clue = 'rewind.clue_long';
  }

  // The foot's clues, only for a vehicle with pedals and a mistake of speed or contact.
  let lift = -1;
  let brake = -1;
  // A bus or lorry brakes on air and swings wide: it gets a line for the rule, not a car's right foot.
  if (world.vehicle.family === 'car' && (mistake.rule === 'tooFast' || mistake.rule === 'contact')) {
    for (let i = earliest; i <= end && (lift < 0 || brake < 0); i++) {
      recorder.read(i, frame);
      if (lift < 0 && Math.abs(frame.player.speed) > frame.vSafe + OVER) lift = i;
      if (brake < 0 && frame.actors.some((a, n) => n < frame.actorCount && a.visible && aheadOf(a) > 0)) brake = i;
    }
  }
  const footAt = (i: number): 'lift' | 'brake' | undefined =>
    clue ? undefined : brake >= 0 && i >= brake ? 'brake' : lift >= 0 && i >= lift ? 'lift' : undefined;

  /** The first frame in which the other's eye has a line to the player's vehicle. */
  function firstSight(): number {
    const shape = footprintOf(world.vehicle);
    const body: Point2[] = shape.map(() => ({ x: 0, z: 0 }));
    const eye = { x: 0, y: 0, z: 0, heading: 0 };
    const { ahead, height } = SEATS[world.actors[other]!.type]!;
    for (let i = earliest; i <= end; i++) {
      recorder.read(i, frame);
      const from = frame.actors[other]!;
      eye.x = from.x + ahead * Math.sin(from.heading);
      eye.y = from.y + height;
      eye.z = from.z - ahead * Math.cos(from.heading);
      placeFootprint(shape, frame.player.x, frame.player.z, frame.player.heading, body);
      if (bodySeen(body, frame.player.y, blocking, eye)) return i;
    }
    return -1;
  }
  const first = other < 0 ? -1 : firstSight();

  let seated = false;
  let start = 0;
  let at = 0;
  let tap = -1;
  let playing = false;
  /** The still pictures, in order, and the one on screen. */
  let stills: number[] = [];
  let shown = 0;

  const share = (i: number): number => (i - start) / Math.max(1, end - start);

  function view(): ReplayView {
    const foot = seated ? undefined : footAt(at);
    let line: TextKey | null = foot ? `rewind.foot_${foot}` : clue;
    let marks: ReplayView['marks'];
    if (seated) {
      if (first < 0) line = playing && !still ? 'rewind.tap_when' : 'rewind.never_seen';
      else if (first === earliest) line = 'rewind.seen_all';
      else if (still ? at >= first : !playing) line = 'rewind.first_sight';
      else line = still ? 'rewind.not_yet' : 'rewind.tap_when';
      if (first > earliest && !playing) marks = { first: share(first), tap: tap < 0 ? undefined : share(tap) };
    }
    return { seatOffered: other >= 0, seated, playing: playing && !still, still, line, foot, marks };
  }

  function begin(): void {
    const clue = lift < 0 ? brake : brake < 0 ? lift : Math.min(lift, brake);
    const from = seated ? first : clue;
    start = from < 0 ? usual : lead(from);
    tap = -1;
    shown = 0;
    stills = [...new Set((seated ? [start, first, end] : [lift, brake, end]).filter((i) => i >= 0))].sort((a, b) => a - b);
    at = still ? stills[0]! : start;
    playing = !still;
  }
  begin();

  return {
    view,
    /** The recorded frame on screen. */
    get at() {
      return at;
    },
    /** The actor whose eyes the picture is seen through. */
    get seat(): number | undefined {
      return seated ? other : undefined;
    },
    /** One step on. True when what is said about the picture has changed. */
    step(): boolean {
      if (!playing) return false;
      const before = footAt(at);
      if (at < end) {
        at++;
        return !seated && footAt(at) !== before;
      }
      playing = false;
      // The other seat ends on the picture of first sight.
      if (seated && first > earliest) at = first;
      return true;
    },
    toggleSeat(): void {
      if (other < 0) return;
      seated = !seated;
      begin();
    },
    tap(): void {
      if (seated && playing && tap < 0) tap = at;
    },
    next(): void {
      shown = (shown + 1) % stills.length;
      at = stills[shown]!;
    },
  };
}

export type Replay = ReturnType<typeof createReplay>;
