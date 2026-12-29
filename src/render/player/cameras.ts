/**
 * The tilted, driver, reveal and top views, and the title view, on one camera.
 * The driver's eye comes from the vehicle data, so other vehicles only need
 * their own numbers.
 */
import { PerspectiveCamera, Vector3 } from 'three';
import type { CarParams, PlayerState, RuleType, View } from '../../sim/types.ts';
import { eyePoint, type EyePoint } from '../../sim/vehicle/shape.ts';
import { createPeek, swing, type Side } from './peek.ts';

export type CarView = Extract<View, 'tilted' | 'driver' | 'reveal' | 'top'> | 'walk' | 'title' | 'other';

const CHANGE_SECONDS = 0.6;
/** How fast the tilted view turns after the car. */
const FOLLOW_SECONDS = 0.8;
const LOOK_INTO = (12 * Math.PI) / 180;
/** Looking over what hides the road: this much higher. */
const OVER = { up: 0.7, heavy: 1.2, seconds: 0.6 };
const DRIVER_DIP = 0.05;
/**
 * Behind and low enough to show the road running away under some sky. `back` and `up`
 * are shares of the vehicle's own numbers; `ahead` is how far down the road it looks.
 */
const TILTED = { fov: 50, back: 0.63, up: 0.33, ahead: 1.2 };
/**
 * A longer lens from further back while something the lesson names stands `from` to `to` metres ahead:
 * it grows, and the own car keeps its size and place, so the road behind and beside stays in the picture.
 * `by` is how many times longer, `calm` with reduced motion; it comes and goes over `ramp` metres.
 */
const CLOSER = { by: 2, calm: 1.4, from: 12, to: 55, ramp: 10, seconds: 0.8 };
/** A look to a side: a wider lens, and from outside a little higher, over the walls. */
const PEEK = { tilted: 64, driver: 70, up: 0.8 };
/** The higher look in reverse, so the space round the vehicle stays in sight. */
const REVERSING = { fov: 35, ahead: 8 };
const TOP = { fov: 35, up: 40, ahead: 8 };
/** Getting down to look: radians a second round the car, metres out past its wheelbase and up. */
const WALK = { turn: 0.55, away: 2.6, up: 1.8 };
/** Low by the roadside in front and to the left of the parked car, drifting a little. */
const TITLE = { fov: 40, up: 1.1, ahead: 5, left: 3.5, drift: 0.4, seconds: 12 };
/** How long the change from the top or title view to the road view takes. */
export const GLIDE_SECONDS = 0.9;
/**
 * The reveal stays under the fog: it climbs no higher than `most` and opens its lens instead.
 * `reach` is the furthest road user it frames at a mistake, `shown` after a careful pass, and
 * `ahead` the road it shows when there is none.
 */
const REVEAL = { fov: 40, widest: 60, least: 14, most: 75, margin: 4, back: 0.35, reach: 40, shown: 80, ahead: 5 };
/** A two-wheeler is small: looked at from nearer and more from behind, or it is a few pixels. */
const REVEAL_BIKE = { least: 5, margin: 1.5, back: 0.8, ahead: 2 };
/** From the other's seat the lens narrows until this many metres round the player fill half the picture. */
const THEIRS = { half: 5, least: 14, most: 60 };
/** A rider sees a little wider, and the head rolls no further than this. */
const RIDER_FOV = 65;
const HEAD_LEAN = (6 * Math.PI) / 180;

/** How far the rider's view rolls for a lean, radians. None with reduced motion. */
export function headLean(lean: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : Math.max(-HEAD_LEAN, Math.min(HEAD_LEAN, lean));
}

interface Shot {
  position: Vector3;
  target: Vector3;
  up: Vector3;
  fov: number;
}

const shot = (): Shot => ({ position: new Vector3(), target: new Vector3(), up: new Vector3(0, 1, 0), fov: 60 });

/** Mistakes about somebody else on the road, who is then framed with the car. */
const ABOUT_OTHERS: ReadonlySet<RuleType> = new Set([
  'tooFast', 'speedUpAfterHorn', 'overCentre', 'swerve', 'wentFirst', 'noShortHorn', 'noLook', 'tooClose', 'reversedToward',
  'reversedWithoutLook', 'joinedInFront', 'movedIntoRoadUser', 'walkerNotGivenWay', 'passedIntoOncoming',
  'overtookWrong', 'madeThemBrake', 'highBeamAtOthers',
]);
/** What was hit is this near; a road user further off had nothing to do with it. */
const TOUCHING = 12;

/** How near a road user has to be to be framed for this mistake. */
function reachFor(rule: RuleType | undefined): number {
  if (rule === undefined || ABOUT_OTHERS.has(rule)) return REVEAL.reach;
  return rule === 'contact' ? TOUCHING : 0;
}

/**
 * The road user the reveal frames. At a mistake about one (`rule`) that is the nearest, if it is
 * near at all. After a careful pass (`passed`) it is the one the line speaks of.
 */
export function revealed<T extends { x: number; z: number }>(car: { x: number; z: number }, actors: readonly T[], passed: boolean, rule?: RuleType): T | null {
  let best: T | null = null;
  let least = passed ? REVEAL.shown : reachFor(rule);
  for (let i = 0; i < (passed ? Math.min(1, actors.length) : actors.length); i++) {
    const apart = Math.hypot(actors[i]!.x - car.x, actors[i]!.z - car.z);
    if (apart >= least) continue;
    least = apart;
    best = actors[i]!;
  }
  return best;
}

/** How far down the road from the car the reveal looks when it frames no road user. */
export const revealAhead = (passed: boolean, rider = false): number => (passed ? 25 : rider ? REVEAL_BIKE.ahead : REVEAL.ahead);

export function createCameras(vehicle: CarParams, reducedMotion = false) {
  const camera = new PerspectiveCamera(60, 1, 0.1, 500);
  const goal = shot();
  const start = shot();
  const now = shot();
  const hidden = new Vector3();
  /** The hidden thing is framed without the car. */
  let alone = false;
  const seat = new Vector3();
  const eye: EyePoint = { x: 0, y: 0, z: 0, heading: 0 };
  let view: CarView = 'tilted';
  let blend = 1;
  let follow = 0;
  /** 0 is the road view, 1 the higher one for reversing. */
  let raise = 0;
  /** 0 is the road view, 1 the one that looks over a roof or a building. */
  let over = 0;
  let blocked = false;
  /** Where the lens would be with nothing to look over. */
  const low = new Vector3();
  let first = true;
  let seconds = CHANGE_SECONDS;
  let shownFor = 0;
  let still = false;
  /** The road user the lesson names, and how much longer the lens is now. */
  const subject = new Vector3();
  let named = false;
  let zoom = 1;
  const peek = createPeek();
  let side: Side = 0;
  /** How far the view is swung, -1 left to 1 right. */
  let looking = 0;

  /** The side the driver looks to. */
  function setLook(next: Side): void {
    side = next;
  }

  /** With reduced motion every change is a cut and the title view does not drift. */
  function setStill(on: boolean): void {
    still = on;
  }

  function setView(next: CarView, instant = false, duration = CHANGE_SECONDS): void {
    if (next === view) return;
    view = next;
    seconds = duration;
    shownFor = 0;
    start.position.copy(now.position);
    start.target.copy(now.target);
    start.up.copy(now.up);
    start.fov = now.fov;
    blend = instant || still ? 1 : 0;
  }

  /** Something between the lens and the road: the tilted view goes up. */
  function setBlocked(on: boolean): void {
    blocked = on;
  }

  /** The thing the reveal view frames together with the car. */
  function setReveal(x: number, y: number, z: number, only = false): void {
    hidden.set(x, y, z);
    alone = only;
  }

  /** The other road user's eye, which looks at the player's vehicle. */
  function setSeat(x: number, y: number, z: number): void {
    seat.set(x, y, z);
  }

  /** The road user the lesson names, or nothing. Only the tilted view comes closer to it. */
  function setSubject(at: { x: number; z: number } | null): void {
    named = at !== null;
    if (at) subject.set(at.x, 0, at.z);
  }

  /** How much longer the lens should be for what is named. */
  function closer(pose: PlayerState): number {
    if (!named) return 1;
    const ahead = (subject.x - pose.x) * Math.sin(pose.heading) - (subject.z - pose.z) * Math.cos(pose.heading);
    const near = Math.max(0, Math.min(1, (ahead - CLOSER.from) / CLOSER.ramp, (CLOSER.to - ahead) / CLOSER.ramp));
    return 1 + ((still ? CLOSER.calm : CLOSER.by) - 1) * near;
  }

  /** Moves the tilted shot back and lengthens the lens, keeping the car where it is on the screen. */
  function comeCloser(pose: PlayerState, back: number, up: number, ahead: number, zoom: number, yaw: number): void {
    const half = Math.tan((goal.fov * Math.PI) / 360);
    const down = Math.atan2(up, back);
    const off = Math.tan(down - Math.atan2(up, back + ahead)) / zoom;
    const reach = (zoom * up) / Math.tan(down - Math.atan(off));
    goal.position.set(pose.x - zoom * back * Math.sin(yaw), pose.y + zoom * up, pose.z + zoom * back * Math.cos(yaw));
    goal.target.set(goal.position.x + reach * Math.sin(yaw), pose.y, goal.position.z - reach * Math.cos(yaw));
    goal.fov = (Math.atan(half / zoom) * 360) / Math.PI;
  }

  function aim(pose: PlayerState, slope: number, bend: number): void {
    const sin = Math.sin(follow);
    const cos = Math.cos(follow);
    goal.up.set(0, 1, 0);
    if (view === 'driver') {
      eyePoint(pose, vehicle, pose.y + slope * vehicle.eye.ahead, eye);
      const yaw = pose.heading + Math.max(-LOOK_INTO, Math.min(LOOK_INTO, bend)) * (1 - Math.abs(looking)) + swing('driver', looking, pose.speed);
      goal.position.set(eye.x, eye.y + pose.heave, eye.z);
      goal.target.set(eye.x + 10 * Math.sin(yaw), goal.position.y + 10 * (slope - DRIVER_DIP), eye.z - 10 * Math.cos(yaw));
      const fov = vehicle.steering === 'bars' ? RIDER_FOV : 60;
      goal.fov = fov + (PEEK.driver - fov) * Math.abs(looking);
      // The head leans with a two-wheeler; a car's lean is always 0.
      const roll = headLean(pose.lean, reducedMotion);
      const tip = Math.sin(roll);
      goal.up.set(tip * Math.cos(pose.heading), Math.cos(roll), tip * Math.sin(pose.heading));
    } else if (view === 'tilted') {
      const mix = (low: number, high: number) => low + (high - low) * raise;
      const back = vehicle.tilted.back * mix(TILTED.back, 1);
      const side = Math.abs(looking);
      const height = vehicle.tilted.up * mix(TILTED.up, 1) * (1 + PEEK.up * side);
      const up = height * (1 + (vehicle.family === 'heavy' ? OVER.heavy : OVER.up) * over);
      const ahead = mix(vehicle.tilted.back * TILTED.back * TILTED.ahead, REVERSING.ahead);
      // The whole rig goes round the vehicle, which stays at the bottom of the picture.
      const yaw = follow + swing('tilted', looking, pose.speed);
      const fov = mix(TILTED.fov, REVERSING.fov);
      low.set(pose.x - back * Math.sin(yaw), pose.y + height, pose.z + back * Math.cos(yaw));
      goal.position.set(pose.x - back * Math.sin(yaw), pose.y + up, pose.z + back * Math.cos(yaw));
      goal.target.set(pose.x + ahead * Math.sin(yaw), pose.y, pose.z - ahead * Math.cos(yaw));
      goal.fov = fov + (PEEK.tilted - fov) * side;
      // The longer lens is for what is ahead, so a look drops it.
      const longer = 1 + (zoom - 1) * (1 - side);
      if (longer > 1.001) comeCloser(pose, back, up, ahead, longer, yaw);
    } else if (view === 'title') {
      const ahead = TITLE.ahead - (still ? 0 : TITLE.drift * Math.min(1, shownFor / TITLE.seconds));
      const forward = { x: Math.sin(pose.heading), z: -Math.cos(pose.heading) };
      goal.position.set(pose.x + forward.x * ahead + forward.z * TITLE.left, pose.y + TITLE.up, pose.z + forward.z * ahead - forward.x * TITLE.left);
      goal.target.set(pose.x, pose.y + 0.8, pose.z);
      goal.fov = TITLE.fov;
    } else if (view === 'walk') {
      // Once round the car at a person's height, starting from behind it.
      const angle = pose.heading + Math.PI + (still ? Math.PI / 4 : shownFor * WALK.turn);
      const away = vehicle.wheelbase + WALK.away;
      goal.target.set(pose.x + (vehicle.wheelbase / 2) * Math.sin(pose.heading), pose.y + 0.4, pose.z - (vehicle.wheelbase / 2) * Math.cos(pose.heading));
      goal.position.set(goal.target.x + away * Math.sin(angle), pose.y + WALK.up, goal.target.z - away * Math.cos(angle));
      goal.fov = 60;
    } else if (view === 'other') {
      goal.position.copy(seat);
      goal.target.set(pose.x, pose.y + 1, pose.z);
      const far = seat.distanceTo(goal.target) || 1;
      goal.fov = Math.max(THEIRS.least, Math.min(THEIRS.most, (Math.atan(THEIRS.half / far) * 360) / Math.PI));
    } else if (view === 'top') {
      goal.target.set(pose.x + TOP.ahead * sin, pose.y, pose.z - TOP.ahead * cos);
      goal.position.copy(goal.target).y += TOP.up;
      goal.up.set(sin, 0, -cos);
      goal.fov = TOP.fov;
    } else {
      const dx = hidden.x - pose.x;
      const dz = hidden.z - pose.z;
      const apart = Math.hypot(dx, dz) || 1;
      // The way of travel stays up, as in the driving views: what was passed lies below the car, not ahead.
      const way = dx * Math.sin(pose.heading) - dz * Math.cos(pose.heading) < 0 ? -1 : 1;
      const close = vehicle.steering === 'bars' ? REVEAL_BIKE : REVEAL;
      // What was passed may still be under a long vehicle, which has to fit as well.
      const long = way < 0 && vehicle.steering !== 'bars' ? vehicle.wheelbase + vehicle.frontOverhang : 0;
      // Looked at alone, an animal is come down to, or it is a few pixels.
      const half = alone ? close.margin / 2 : apart / 2 + Math.max(close.margin, long);
      // How far from the car to the hidden thing the middle of the picture is.
      const along = alone ? 1 : 0.5;
      const height = Math.min(REVEAL.most, Math.max(alone ? close.least / 2 : close.least, half / Math.tan((REVEAL.fov * Math.PI) / 360)));
      const back = (way * height * close.back) / apart;
      goal.target.set(pose.x + dx * along, (pose.y + hidden.y) / 2, pose.z + dz * along);
      goal.position.set(goal.target.x - dx * back, goal.target.y + height, goal.target.z - dz * back);
      goal.up.set((way * dx) / apart, 0, (way * dz) / apart);
      goal.fov = Math.max(REVEAL.fov, Math.min(REVEAL.widest, (Math.atan(half / height) * 360) / Math.PI));
    }
  }

  /** `dt` is frame time. `slope` is rise per metre under the car, `bend` the road's turn a little ahead. */
  /** `fixed` holds the tilted view to one heading, for a ground that is ridden round and round. */
  function update(dt: number, pose: PlayerState, slope: number, bend: number, fixed?: number): void {
    const toward = view === 'tilted' && fixed !== undefined ? fixed : pose.heading;
    const turn = Math.atan2(Math.sin(toward - follow), Math.cos(toward - follow));
    follow += first ? turn : turn * (1 - Math.exp(-dt / FOLLOW_SECONDS));
    first = false;
    shownFor += dt;
    const reversing = pose.selector === 'R' ? 1 : 0;
    raise = still ? reversing : Math.max(0, Math.min(1, raise + (reversing ? dt : -dt) / CHANGE_SECONDS));
    over = still ? Number(blocked) : Math.max(0, Math.min(1, over + (blocked ? dt : -dt) / OVER.seconds));
    zoom += (closer(pose) - zoom) * (1 - Math.exp(-dt / CLOSER.seconds));
    looking = peek.update(side, dt, still || reducedMotion);
    aim(pose, slope, bend);
    blend = Math.min(1, blend + dt / seconds);
    const k = blend * blend * (3 - 2 * blend);
    now.position.lerpVectors(start.position, goal.position, k);
    now.target.lerpVectors(start.target, goal.target, k);
    now.up.lerpVectors(start.up, goal.up, k).normalize();
    now.fov = start.fov + (goal.fov - start.fov) * k;
    if (blend === 1) {
      now.position.copy(goal.position);
      now.target.copy(goal.target);
      now.up.copy(goal.up);
      now.fov = goal.fov;
    }
    camera.position.copy(now.position);
    camera.up.copy(now.up);
    camera.lookAt(now.target);
    const near = view === 'driver' || view === 'other' ? 0.1 : 1;
    if (camera.fov !== now.fov || camera.near !== near) {
      camera.fov = now.fov;
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  }

  function resize(aspect: number): void {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  return {
    camera,
    setView,
    setStill,
    setReveal,
    setSeat,
    setSubject,
    setBlocked,
    low,
    setLook,
    update,
    resize,
    get view() {
      return view;
    },
    /** The cabin replaces the outside of the car once the change has arrived. */
    get inside() {
      return view === 'driver' && blend > 0.8;
    },
  };
}
