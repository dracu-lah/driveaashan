/**
 * The player's auto-rickshaw, outside and from the driver's seat. Our own
 * unbranded shape; sizes come from the vehicle data. Origin: rear axle on the
 * ground, forward = -z. A lifted wheel rolls the vehicle about the other rear
 * wheel: it never goes over.
 */
import { Group, type Mesh, Mesh as Glass, MeshBasicMaterial, type Object3D, PlaneGeometry } from 'three';
import type { PlayerState } from '../../sim/types.ts';
import { VEHICLES } from '../../sim/vehicle/index.ts';
import { MODEL_COLOURS, Parts, type Point } from '../kit.ts';
import { LIVERY } from '../palette.ts';
import { createAutoControls } from './autoControls.ts';
import type { PlayerVehicle, VehiclePart } from './index.ts';

const AUTO = VEHICLES.auto;
const MOST_STEER = 0.75;
/** Turn of the bars in the driver's view at most, radians. */
const MOST_BARS = 0.6;
const LEVER_TRAVEL = 0.32;
/** Turn of the left grip for each gear, radians. */
const TWIST = 0.32;

function mesh(name: string, build: (p: Parts) => void): Mesh {
  const p = new Parts();
  build(p);
  return p.mesh(name);
}

/** Rolls `group` so that the wheel on the lifted side leaves the road. */
function tip(group: Object3D, lift: number): void {
  const pivot = -Math.sign(lift) * (AUTO.trackRear / 2);
  group.rotation.z = lift;
  group.position.set(pivot * (1 - Math.cos(lift)), -pivot * Math.sin(lift), 0);
}

function body(p: Parts): void {
  const { body: paint, top } = LIVERY.auto;
  const half = AUTO.width / 2;
  const tail = -AUTO.rearOverhang;
  const nose = AUTO.wheelbase + AUTO.frontOverhang;
  const r = AUTO.wheelRadius;
  for (const s of [-1, 1]) p.wheel(r, AUTO.tyreWidth, s * (AUTO.trackRear / 2), 0);
  // Rear tub with round arches, open middle, then the rounded snout over the one front wheel.
  const tub: Point[] = [[tail, 0.34], [-0.26, 0.34], [-0.24, 0.45], [0, 0.5], [0.24, 0.45], [0.26, 0.3], [0.56, 0.3], [0.56, 0.62], [0.42, 0.74], [0.42, 1.0], [tail + 0.04, 1.0], [tail, 0.8]];
  p.side(paint, tub, AUTO.width);
  p.box('dark', 1.0, 0.07, 1.25, 0, 0.32, -1.06);
  const snout: Point[] = [[1.66, 0.42], [1.8, 0.52], [2.14, 0.52], [nose, 0.68], [nose - 0.08, 0.96], [nose - 0.28, 1.06], [1.68, 1.06], [1.6, 0.9]];
  p.side(paint, snout, 0.68);
  p.box(top, 0.72, 0.13, 0.06, 0, 0.94, -(nose - 0.1), -0.35);
  p.box('lamp', 0.16, 0.1, 0.04, 0, 0.78, -nose + 0.01);
  // Windscreen, upright and slightly raked, in a dark frame.
  p.box('glass', 0.9, 0.4, 0.025, 0, 1.3, -1.79, 0.12);
  for (const s of [-1, 1]) p.bar('dark', [s * 0.47, 1.0, -1.81], [s * 0.47, 1.56, -1.74], 0.05);
  // Arched roof, highest over the driver, falling to the back curtain.
  const hood: Point[] = [[tail, 1.5], [tail + 0.1, 1.62], [0.4, AUTO.height], [1.45, AUTO.height - 0.01], [1.76, 1.6], [1.74, 1.52], [tail + 0.04, 1.46]];
  p.side(top, hood, AUTO.width - 0.08);
  p.side(paint, [[tail, 0.98], [tail, 1.5], [tail + 0.1, 1.5], [tail + 0.1, 0.98]], AUTO.width - 0.1);
  p.box('glass', 0.5, 0.2, 0.02, 0, 1.24, -tail + 0.01);
  p.box(top, AUTO.width - 0.04, 0.12, 0.02, 0, 0.9, -tail + 0.01);
  for (const s of [-1, 1]) {
    p.bar('dark', [s * (half - 0.04), 0.98, -0.36], [s * (half - 0.06), 1.52, -0.34], 0.05);
    p.box(top, 0.025, 0.16, 0.74, s * (half - 0.004), 0.84, 0);
    p.box('red', 0.09, 0.14, 0.03, s * 0.5, 0.7, -tail + 0.015);
    p.bar('dark', [s * 0.46, 1.12, -1.82], [s * 0.66, 1.2, -1.86], 0.02);
    p.box('dark', 0.05, 0.16, 0.1, s * 0.68, 1.22, -1.86);
  }
  // Bench for three, and the driver on the centre seat.
  p.box('brown', 1.0, 0.12, 0.42, 0, 0.66, 0.02);
  p.box('brown', 0.42, 0.1, 0.3, 0, 0.66, -1.1);
  p.bar('shirtSky', [0, 0.74, -1.1], [0, 1.16, -1.16], 0.28);
  p.ball('skin', 0.11, 0, 1.33, -1.18);
  p.ball('dark', 0.1, 0, 1.39, -1.16);
  for (const s of [-1, 1]) {
    p.bar('shirtSky', [s * 0.17, 1.12, -1.18], [s * 0.3, 1.0, -1.45], 0.08);
    p.bar('skin', [s * 0.3, 1.0, -1.45], [s * 0.24, 1.0, -1.7], 0.06);
    p.bar('dark', [s * 0.1, 0.72, -1.15], [s * 0.16, 0.66, -1.5], 0.12);
    p.bar('dark', [s * 0.16, 0.66, -1.5], [s * 0.16, 0.38, -1.6], 0.1);
  }
  p.box('dark', 0.52, 0.035, 0.035, 0, 1.0, -1.7);
}

/** Front wheel and its mudguard, built round the steering axis. */
function front(p: Parts): void {
  const r = AUTO.wheelRadius;
  p.wheel(r, AUTO.tyreWidth, 0, 0);
  p.side(LIVERY.auto.body, [[-r - 0.04, r + 0.08], [-0.1, 2 * r + 0.07], [0.12, 2 * r + 0.06], [r + 0.05, r + 0.08], [0, 2 * r + 0.02]], 0.2);
}

function outside() {
  const model = new Group();
  model.name = 'auto';
  const tilt = new Group();
  const steering = new Group();
  steering.position.z = -AUTO.wheelbase;
  steering.add(mesh('front', front));
  tilt.add(mesh('body', body), steering);
  model.add(tilt);

  return {
    model,
    update(state: PlayerState): void {
      model.position.set(state.x, state.y, state.z);
      model.rotation.y = -state.heading;
      steering.rotation.y = -Math.max(-MOST_STEER, Math.min(MOST_STEER, state.steer));
      tip(tilt, state.lift);
    },
  };
}

/** Heights below the eye and distances ahead of it, metres. */
const BAR = { below: 0.33, ahead: 0.62 };
const MIRROR = { x: 0.47, below: 0.19, ahead: 0.74, width: 0.11, height: 0.14 };

/** 6 draw calls: screen, bars, left grip, lever and two mirrors. */
function cab() {
  const { body: paint, top } = LIVERY.auto;
  const { eye } = AUTO;
  const cabin = new Group();
  cabin.name = 'autoCab';
  const seen = new Group();
  cabin.add(seen);
  const y = (below: number) => eye.height - below;
  const at = (ahead: number) => -(eye.ahead + ahead);

  seen.add(mesh('screen', (p) => {
    p.box(paint, 0.98, 0.07, 0.12, 0, y(0.5), at(0.84));
    p.box(top, 0.98, 0.018, 0.02, 0, y(0.46), at(0.78));
    p.box('dark', 0.16, 0.045, 0.03, 0, y(0.445), at(0.77));
    for (const s of [-1, 1]) {
      p.bar('dark', [s * 0.49, y(0.5), at(0.82)], [s * 0.45, y(-0.34), at(0.62)], 0.045);
      p.bar('dark', [s * 0.48, y(MIRROR.below + 0.08), at(MIRROR.ahead + 0.06)], [s * MIRROR.x, y(MIRROR.below), at(MIRROR.ahead + 0.02)], 0.014);
      p.box('dark', MIRROR.width + 0.024, MIRROR.height + 0.024, 0.02, s * MIRROR.x, y(MIRROR.below), at(MIRROR.ahead + 0.012));
    }
    p.box('dark', 0.94, 0.05, 0.08, 0, y(-0.36), at(0.6));
    p.bar('dark', [0.02, y(0.45), at(0.81)], [0.14, y(0.34), at(0.78)], 0.01);
  }));

  // The handlebar turns about the column; hands turn with it.
  const bars = new Group();
  bars.position.z = at(BAR.ahead + 0.14);
  const inBars = new Group();
  inBars.position.z = -bars.position.z;
  bars.add(inBars);
  seen.add(bars);
  const grip = (s: number): [number, number, number] => [s * 0.27, y(BAR.below), at(BAR.ahead)];

  /** A gloveless hand over a grip with its forearm coming up from below. */
  const hand = (p: Parts, s: 1 | -1, [x, gy, z]: [number, number, number]): void => {
    p.ball('skin', 0.038, x, gy + 0.012, z, [1.3, 0.8, 1]);
    for (let i = -1; i <= 1; i++) p.box('skin', 0.019, 0.02, 0.062, x + i * 0.022, gy + 0.022, z - 0.012);
    p.bar('shirtSky', [x + s * 0.01, gy - 0.005, z + 0.035], [x + s * 0.07, gy - 0.2, z + 0.23], 0.062);
  };

  inBars.add(mesh('bars', (p) => {
    p.bar('silver', [-0.2, y(BAR.below), at(BAR.ahead)], [0.2, y(BAR.below), at(BAR.ahead)], 0.03);
    p.bar('silver', [0, y(BAR.below), at(BAR.ahead)], [0, y(0.52), at(BAR.ahead + 0.14)], 0.055);
    p.box(paint, 0.17, 0.07, 0.07, 0, y(BAR.below + 0.02), at(BAR.ahead + 0.02));
    p.bar('tyre', [0.19, y(BAR.below), at(BAR.ahead)], [0.34, y(BAR.below), at(BAR.ahead)], 0.04);
    hand(p, 1, grip(1));
    // The fixed mark the gear ring is read against.
    p.box('red', 0.012, 0.03, 0.012, -0.175, y(BAR.below - 0.045), at(BAR.ahead));
  }));

  const twist = new Group();
  twist.name = 'gearGrip';
  twist.position.set(...grip(-1));
  const left = mesh('leftGrip', (p) => {
    p.bar('tyre', [-0.19, y(BAR.below), at(BAR.ahead)], [-0.34, y(BAR.below), at(BAR.ahead)], 0.042);
    p.roller('silver', 0.034, 0.025, -0.18, y(BAR.below), at(BAR.ahead), 12);
    for (let i = 0; i < 5; i++) {
      const angle = i * TWIST;
      p.box(i === 0 ? 'leafLight' : 'dark', 0.028, 0.008, 0.008, -0.18, y(BAR.below) + 0.035 * Math.cos(angle), at(BAR.ahead) + 0.035 * Math.sin(angle), angle);
    }
    hand(p, -1, grip(-1));
  });
  left.position.set(...grip(-1)).negate();
  twist.add(left);

  const lever = new Group();
  lever.name = 'leftLever';
  lever.position.set(-0.19, y(BAR.below - 0.005), at(BAR.ahead + 0.07));
  lever.add(mesh('lever', (p) => {
    p.bar('silver', [0, 0, 0], [-0.15, 0, 0.01], 0.018);
    p.ball('dark', 0.018, 0, 0, 0);
  }));
  inBars.add(twist, lever);

  const glass = new MeshBasicMaterial({ color: MODEL_COLOURS.glass });
  const [leftGlass, rightGlass] = [-1, 1].map((s) => {
    const made = new Glass(new PlaneGeometry(MIRROR.width, MIRROR.height), glass);
    made.position.set(s * MIRROR.x, y(MIRROR.below), at(MIRROR.ahead));
    seen.add(made);
    return made;
  });
  cabin.userData.mirrors = { left: leftGlass, right: rightGlass };

  return {
    cabin,
    update(state: PlayerState): void {
      cabin.position.set(state.x, state.y + state.heave, state.z);
      cabin.rotation.y = -state.heading;
      tip(seen, state.lift);
      bars.rotation.y = -Math.max(-MOST_BARS, Math.min(MOST_BARS, state.steer));
      const { shift } = state;
      lever.rotation.y = LEVER_TRAVEL * Math.max(state.clutch, shift.clutch);
      const gear = shift.kind ? shift.from + (shift.to - shift.from) * shift.t : state.gear;
      twist.rotation.x = -TWIST * Math.max(0, gear);
    },
  };
}

export function makeAuto(): PlayerVehicle {
  const seen = outside();
  const inside = cab();
  return {
    car: seen.model,
    cabin: inside.cabin,
    update(player: PlayerState): void {
      seen.update(player);
      inside.update(player);
    },
  };
}

export const autoPart: VehiclePart = { make: makeAuto, controls: createAutoControls };
