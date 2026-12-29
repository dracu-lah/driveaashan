/**
 * A careful driver: slow enough for what it can see, one short horn, and stopped
 * for traffic ahead. The instructor's foot at the end of a pass.
 */
import { coursePoint } from '../sim/course.ts';
import { pathU, pointOnPath } from '../sim/path.ts';
import { holesOn } from '../sim/road/potholes.ts';
import { POTHOLE_KMH } from '../sim/rules/index.ts';
import { doorOf, isPassenger } from '../sim/stops.ts';
import { ACTOR_SHAPES } from '../sim/traffic.ts';
import { mayGo, onRing, waitLine } from '../sim/town/lines.ts';
import { pieceLength } from '../sim/road/lane.ts';
import type { DriveInput } from '../sim/types.ts';
import { aimSteer, maxSteer } from '../sim/vehicle/steering.ts';
import { frontReach } from '../sim/vehicle/shape.ts';
import type { Sim } from '../sim/world.ts';

/** Metres ahead at which it stops for a road user. */
const STOP_WITHIN = 25;
/** Room kept behind a slower vehicle in a town street, and short of a standing one, m. */
const FOLLOW = 8;
const HALT_SHORT = 3;
/** A vehicle this near the learner's line across the road is in its lane, m. */
const IN_LANE = 1.4;
/** Where it holds the middle of the car in the bend, metres left of centre, so the right tyres stay over its own side. */
const KEEP_LEFT = -0.85;

/** Pedals that bring the car to `speed` m/s. */
export function pedals(now: number, speed: number): Partial<DriveInput> {
  if (speed <= 0) return { brake: 0.6 };
  // Enough brake to hold the speed down the 6 percent slope.
  if (now > speed - 0.1) return { brake: Math.max(0, Math.min(1, now - speed + 0.08)) };
  return { throttle: Math.min(1, speed - now) };
}

/** Walking pace on a two-wheeler's course, and how far ahead it looks along it, m. */
const COURSE_SPEED = 6.5 / 3.6;
const COURSE_AHEAD = 1.6;
/** How far ahead a hill is seen coming, m, and the speed it brakes over on the way down, m/s. */
const HILL_AHEAD = 30;
const HILL_FASTEST = 27 / 3.6;
const ahead = { x: 0, z: 0, y: 0, heading: 0 };
/** Gentle braking into a stop, m/s^2. */
const GENTLE = 1.2;

/** A two-wheeler's or an auto's part: round the course at walking pace, and to a gentle stop in the box. */
function rider(run: Sim, speed: number): { speed: number; steer: number } {
  const { world, progress, course, pass, path } = run;
  const { player, vehicle } = world;
  let steer = 0;
  if (course && !run.onCourse.done) {
    speed = Math.min(speed, COURSE_SPEED);
    const goal = coursePoint(course, run.onCourse.along + COURSE_AHEAD, { x: 0, z: 0 });
    const alpha = Math.atan2(goal.x - player.x, player.z - goal.z) - player.heading;
    const delta = Math.atan((2 * vehicle.wheelbase * Math.sin(alpha)) / Math.hypot(goal.x - player.x, goal.z - player.z));
    const most = maxSteer(vehicle, player.speed, Math.min(vehicle.ayMax, 2));
    // The inverse of the bars' response curve.
    steer = Math.sign(delta) * Math.min(1, Math.abs(delta) / most) ** (2 / 3);
  }
  if (pass.stopIn) {
    const { piece, from, to } = pass.stopIn;
    const gap = pathU(path, piece, (from + to) / 2) - progress.u - frontReach(vehicle);
    speed = Math.min(speed, gap <= 0.3 ? 0 : Math.sqrt(2 * GENTLE * gap));
  }
  return { speed, steer };
}

/** `keepLeft` also moves it over in the bend, which the careful habits of the real level ask for. */
export function careful(run: Sim, keepLeft = false): DriveInput {
  const drive = driveFor(run, keepLeft);
  return run.world.config.levelId.startsWith('town.') ? rideHabits(run, drive) : drive;
}

/** How near someone crossing in front keeps a rider standing, m. */
const INSIDE = 25;

/** Coming across the road in front, near. */
function stillCrossing({ player }: Sim['world'], actor: Sim['world']['actors'][number]): boolean {
  const dx = actor.x - player.x;
  const dz = actor.z - player.z;
  const across = Math.abs(Math.sin(actor.heading - player.heading)) > 0.7;
  const coming = dx * Math.sin(actor.heading) - dz * Math.cos(actor.heading) < 0;
  return actor.visible && actor.speed > 0.3 && across && coming && dx * Math.sin(player.heading) - dz * Math.cos(player.heading) > 0 && Math.hypot(dx, dz) < INSIDE;
}

/** Metres short of a pothole from which a two-wheeler or an auto is down to its speed for it. */
const HOLE_AHEAD = 25;

/**
 * In a town street a stop at a line needs both brakes of a two-wheeler, and a
 * pothole asks less speed of two or three wheels than the car is driven at.
 */
function rideHabits({ world, path, progress }: Sim, drive: DriveInput): DriveInput {
  // Two and three wheels get away sooner than a car: they let whoever is still crossing get over first.
  if (world.vehicle.family !== 'car' && world.player.speed < 0.5 && world.actors.some((a) => stillCrossing(world, a))) {
    drive = { ...drive, throttle: 0, brake: 0.6 };
  }
  const limit = POTHOLE_KMH[world.vehicle.family];
  if (limit !== undefined && holesOn(path.pieces).some((h) => h.to > progress.u && h.from - progress.u < HOLE_AHEAD)) {
    const feet = pedals(world.player.speed, (limit - 2) / 3.6);
    if (feet.brake) drive = { ...drive, throttle: 0, brake: Math.max(drive.brake, feet.brake) };
  }
  return world.vehicle.family === 'twoWheeler' ? { ...drive, frontBrake: drive.brake } : drive;
}

function driveFor(run: Sim, keepLeft: boolean): DriveInput {
  // By the line that comes next, so that one pass may have stop lines and lights.
  const front = run.progress.u + frontReach(run.world.vehicle);
  const kind = run.town.lines.find(({ u }) => u > front - PASSED)?.line.kind;
  if (kind === 'stop' || kind === 'giveWay') return atJunction(run);
  if (run.town.lines.some(({ line }) => line.kind === 'signal' || line.kind === 'gate' || line.kind === 'rail')) return atCrossings(run);
  if (run.pass.tracks) return atJunction(run);
  const { world, progress } = run;
  let speed = Math.min(20 / 3.6, 0.95 * world.sight.vSafe);
  const passengers = passengerSpecs(run);
  const lane = mindAhead(run);
  for (const actor of world.actors) {
    // Waiting to get on: stopped for beside them, not short of them.
    if (lane.followed.has(actor.id) || passengers.some((spec) => spec.id === actor.id)) continue;
    const gap = Math.hypot(actor.x - world.player.x, actor.z - world.player.z);
    const ahead = (actor.x - world.player.x) * Math.sin(world.player.heading) -
      (actor.z - world.player.z) * Math.cos(world.player.heading);
    const beside = actor.speed === 0 && Math.abs(-actor.t - world.player.t) > 1.7;
    if (actor.visible && ahead > 0 && gap < STOP_WITHIN && !beside) speed = 0;
  }
  speed = Math.min(speed, lane.speed);
  const toBend = progress.lineU - progress.u;
  // A walker has the inside edge, so it stays where it is.
  const left = keepLeft && toBend < 50 && world.player.t > KEEP_LEFT && !world.actors.some((a) => a.id === 'walker');
  const ride = world.vehicle.family === 'car' ? null : rider(run, speed);
  if (ride) speed = ride.speed;
  const stop = passengerStop(run);
  const waitFor = Math.min(stop?.speed ?? Infinity, narrowSpeed(run));
  speed = Math.min(speed, waitFor);
  const drive: DriveInput = {
    steer: ride ? ride.steer : left ? -0.1 : 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, look: null,
    indicator: null, horn: toBend < 30 && toBend > 28, holdSpeed: false, door: null, ...pedals(world.player.speed, speed),
  };
  holdLine(run, drive);
  if (stop?.open) return { ...drive, throttle: 0, brake: 0.6, door: doorOf(world.vehicle).needsDoor ? 'open' : null };
  return world.vehicle.family === 'heavy' ? heavy(run, drive, waitFor !== Infinity) : drive;
}

/** Where path help has let go, it steers the line the help was holding. */
function holdLine(run: Sim, drive: DriveInput): DriveInput {
  const { world, help } = run;
  if ((help.share ?? 1) < 1) {
    const delta = aimSteer(world.vehicle, help.alpha, help.lookahead);
    const most = maxSteer(world.vehicle, world.player.speed, world.vehicle.ayMax);
    // The inverse of the wheel's response curve.
    drive.steer = Math.sign(delta) * Math.min(1, Math.abs(delta) / most) ** (2 / 3);
  }
  return drive;
}

/** For each run: the line it last stood at and went on from, with the attempt, and since when it stands. */
const gone = new WeakMap<Sim, string>();
const standing = new WeakMap<Sim, number>();
/** Speed into a junction, m/s, from this far before its turn piece to this far into it, m. */
const THROUGH = 12 / 3.6;
const SLOW_FROM = 10;
const SLOW_TO = 8;
/** Signals left this far before the way out of a roundabout, m. */
const EXIT_SIGNAL = 8;
/** A line this far behind the front is done with, m. */
const PASSED = 1.5;
/** Stops this far short of someone crossing, m. */
const WALKER_ROOM = 2;
/** Stood long enough to count as stopped, s. */
const PAUSE = 1;

/** A town junction: signal, stop at the line, look both ways, and go when nobody who goes first is coming. */
function atJunction(run: Sim): DriveInput {
  const { world, progress, path, town } = run;
  const { player } = world;
  // One junction after another: the first line the front has not passed, else the first junction's mouth.
  const front = progress.u + frontReach(world.vehicle);
  const line = waitLine(path, town.lines.filter((each) => each.u > front - PASSED));
  let speed = Math.min(20 / 3.6, 0.95 * world.sight.vSafe);
  let look: DriveInput['look'] = null;
  const key = `${world.attempt}:${line?.line.id}`;
  if (line && gone.get(run) !== key) {
    const gap = line.u - front;
    speed = Math.min(speed, gap <= 0.4 ? 0 : Math.sqrt(2 * GENTLE * (gap - 0.3)));
    if (gap > 0.6 || player.speed >= 0.05) standing.delete(run);
    else {
      const since = standing.get(run) ?? world.time;
      standing.set(run, since);
      const fresh = (target: 'leftShoulder' | 'rightMirror', within: number) => {
        const at = world.looks.last[target];
        return at !== undefined && world.time - at < within;
      };
      if (!fresh('leftShoulder', 2)) look = 'leftShoulder';
      else if (!fresh('rightMirror', 1)) look = 'rightMirror';
      else if (world.time - since >= PAUSE && mayGo(run, line)) gone.set(run, key);
    }
  }
  // Someone just in front, as the one followed round the corner.
  const lane = mindAhead(run);
  speed = Math.min(speed, lane.speed);
  const sin = Math.sin(player.heading);
  const cos = Math.cos(player.heading);
  for (const actor of world.actors) {
    if (lane.followed.has(actor.id)) continue;
    const dx = actor.x - player.x;
    const dz = actor.z - player.z;
    const ahead = dx * sin - dz * cos;
    if (actor.visible && actor.speed > 0 && ahead > 0 && ahead < 12 && Math.abs(dx * cos + dz * sin) < 2) speed = 0;
  }
  // Gently through every mouth.
  for (const piece of path.pieces) {
    if (piece.road.junction && front > piece.start - SLOW_FROM && front < piece.start + SLOW_TO) speed = Math.min(speed, THROUGH);
  }
  // Someone on foot crossing ahead: stop short of them until they are over.
  for (const actor of town.actors) {
    if (actor.spec.track !== undefined || actor.spec.heading !== 'crossing' || actor.state.speed === 0) continue;
    const gap = actor.u - progress.u - frontReach(world.vehicle) - WALKER_ROOM;
    if (gap > -1) speed = Math.min(speed, Math.sqrt(2 * GENTLE * Math.max(0, gap)));
  }
  return {
    steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, horn: false, holdSpeed: false, door: null, look,
    indicator: signalFor(run),
    ...pedals(player.speed, speed),
  };
}

/** The signal for the next junction, once it is near. */
function signalFor({ world, progress, path }: Sim): DriveInput['indicator'] {
  // Round an island: nothing on the way in, left once past the exit before its own.
  const out = path.pieces.findIndex((p, i) => !onRing(p) && i > 0 && onRing(path.pieces[i - 1]!));
  if (out > 0) {
    const near = path.pieces[out]!.start - progress.u - frontReach(world.vehicle) < EXIT_SIGNAL;
    return near && world.player.indicator === 'off' ? 'left' : null;
  }
  const turn = path.pieces.find((p) => p.road.junction && p.start + pieceLength(p.road) > progress.u);
  if (!turn || turn.start - progress.u >= 30 || progress.u > turn.start || world.player.indicator !== 'off') return null;
  const { curvature } = turn.road;
  /** To the right as driven: negative to the left, near 0 straight on. */
  const bend = (turn.rev ? -1 : 1) * curvature[Math.floor(curvature.length / 2)]!;
  return Math.abs(bend) > 0.02 ? (bend < 0 ? 'left' : 'right') : null;
}

/** Lights, gates and rails: stop at the next line that is not open; at rails with no gate, check first. */
function atCrossings(run: Sim): DriveInput {
  const { world, progress, town } = run;
  const { player } = world;
  const front = progress.u + frontReach(world.vehicle);
  const line = town.lines.find(({ u }) => u > front);
  let speed = Math.min(20 / 3.6, 0.95 * world.sight.vSafe);
  let look: DriveInput['look'] = null;
  let handbrake = false;
  if (line && !mayGo(run, line)) {
    const gap = line.u - front;
    speed = Math.min(speed, gap <= 0.4 ? 0 : Math.sqrt(2 * GENTLE * (gap - 0.3)));
    if (line.line.kind === 'rail' && gap <= 1 && player.speed < 0.05) {
      handbrake = true;
      const fresh = (target: 'leftShoulder' | 'rightShoulder', within: number) => world.time - (world.looks.last[target] ?? -Infinity) < within;
      if (!fresh('leftShoulder', 2)) look = 'leftShoulder';
      else if (!fresh('rightShoulder', 1)) look = 'rightShoulder';
    }
  }
  const lane = mindAhead(run);
  speed = Math.min(speed, lane.speed);
  const sin = Math.sin(player.heading);
  const cos = Math.cos(player.heading);
  for (const actor of world.actors) {
    if (lane.followed.has(actor.id)) continue;
    const dx = actor.x - player.x;
    const dz = actor.z - player.z;
    const ahead = dx * sin - dz * cos;
    if (actor.type !== 'train' && ahead > 0 && ahead < 10 && Math.abs(dx * cos + dz * sin) < 2) speed = 0;
  }
  return {
    steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake, gear: null, horn: false, holdSpeed: false, door: null, look,
    indicator: signalFor(run),
    ...pedals(player.speed, speed),
  };
}

/**
 * What is ahead in its own lane, whatever the level: people part way across, a
 * vehicle going the same way, and stripes with no room beyond them. `speed` is
 * the most this allows; `followed` are the vehicles it stays behind, never overtakes.
 */
function mindAhead(run: Sim): { speed: number; followed: ReadonlySet<string> } {
  const { world, progress, path, pass, rules } = run;
  const { player } = world;
  const front = progress.u + frontReach(world.vehicle);
  const followed = new Set<string>();
  let speed = Infinity;
  const stopBy = (gap: number) => (speed = Math.min(speed, gap <= 0.3 ? 0 : Math.sqrt(2 * GENTLE * (gap - 0.2))));
  const variants = pass.variants.flatMap((v) => v.actors);
  for (const actor of world.actors) {
    const spec = variants.find((s) => s.id === actor.id);
    // Traffic on a track is the junction's business, passengers the stop's.
    if (!actor.visible || !spec || spec.track !== undefined || isPassenger(spec.after) || spec.heading === 'oncoming') continue;
    if (!path.pieces.some((p) => p.road.id === actor.piece)) continue;
    const u = pathU(path, actor.piece, actor.s);
    if (spec.heading === 'crossing') {
      if (actor.speed > 0 && u > front) stopBy(u - 2.5 - front);
      continue;
    }
    const rear = u - ACTOR_SHAPES[actor.type].rear;
    const gap = rear - front;
    if (gap < -1 || gap > STOP_WITHIN || Math.abs(actor.t - player.t) > IN_LANE) continue;
    followed.add(actor.id);
    if (actor.speed < 0.3) stopBy(gap - HALT_SHORT);
    else speed = Math.min(speed, Math.max(0, actor.speed + (gap - FOLLOW) * 0.3));
    for (const rule of rules) {
      if (rule.type !== 'stoppedOnCrossing' || (rule.passes && !rule.passes.includes(pass.id))) continue;
      if (!rule.piece || rule.from === undefined || rule.to === undefined) continue;
      const from = pathU(path, rule.piece, rule.from);
      // No room past the stripes: wait before them.
      if (front <= from && actor.speed < 1 && rear < pathU(path, rule.piece, rule.to) + front - progress.u + 3) stopBy(from - front - 1.2);
    }
  }
  return { speed, followed };
}

const passengerSpecs = (run: Sim) => run.pass.variants.flatMap((v) => v.actors).filter((spec) => isPassenger(spec.after));

/** Stops with the step beside the first person still to get on or down. */
function passengerStop(run: Sim): { speed: number; open: boolean } | null {
  const { world, progress, path } = run;
  const specs = passengerSpecs(run);
  let nearest = Infinity;
  for (const actor of world.actors) {
    const spec = specs.find((s) => s.id === actor.id);
    if (!spec?.parkedAt || actor.served) continue;
    const { piece, s } = spec.parkedAt;
    const gap = pathU(path, piece, s) - progress.u - doorOf(world.vehicle).ahead;
    if (gap > -2) nearest = Math.min(nearest, gap);
  }
  if (nearest > STOP_WITHIN) return null;
  return { speed: Math.sqrt(2 * GENTLE * Math.max(0, nearest - 0.2)), open: nearest < 0.5 && world.player.speed < 0.1 };
}

/** Waits short of a narrow place while someone is coming through it. */
function narrowSpeed(run: Sim): number {
  const { world, progress, path, pass, rules } = run;
  for (const rule of rules) {
    if ((rule.passes && !rule.passes.includes(pass.id)) || rule.type !== 'droveIntoNarrow' || !rule.piece || rule.from === undefined || rule.to === undefined) continue;
    const from = pathU(path, rule.piece, rule.from);
    const gap = from - progress.u - frontReach(world.vehicle) - 2;
    const coming = world.actors.some((a) => a.visible && a.speed > 0.1 && (a.x - world.player.x) * Math.sin(world.player.heading) -
      (a.z - world.player.z) * Math.cos(world.player.heading) > 0);
    if (coming && gap > -1 && gap < 40) return Math.sqrt(2 * GENTLE * Math.max(0, gap));
  }
  return Infinity;
}

/** Waits for the air, shuts the door and lets a low gear hold it down a hill. */
function heavy(run: Sim, drive: DriveInput, stopping: boolean): DriveInput {
  const { world, progress, path } = run;
  const { player, vehicle } = world;
  if (vehicle.air && player.air < vehicle.air.warn) return { ...drive, throttle: 0, brake: 0 };
  if (player.door === 'open') return { ...drive, throttle: 0, door: 'closed' };
  const rise = pointOnPath(path, progress.u + HILL_AHEAD, 0, ahead).y - player.y;
  if (rise > -HILL_AHEAD * 0.02) return drive;
  if (stopping) return { ...drive, holdSpeed: true };
  return { ...drive, holdSpeed: true, throttle: 0, brake: player.speed > HILL_FASTEST ? 0.3 : 0 };
}
