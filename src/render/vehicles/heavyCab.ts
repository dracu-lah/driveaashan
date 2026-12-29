/**
 * The driver's seat of the bus, the lorry and the small goods carrier: screen
 * frame, two tall side mirrors, and the wheel, hands, gear lever, pedals, feet,
 * air gauge needle and door that move. 4 draw calls.
 */
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type { PlayerState, Vehicle } from '../../sim/types.ts';
import { coachPose, createCoachPose } from '../../sim/vehicle/coach.ts';
import { type ModelColour, MODEL_COLOURS, type Parts } from '../kit.ts';
import { mesh } from './heavyBody.ts';
import { moved, Movers, stretched, turned } from './movers.ts';

/** Metres. Heights are below the eye and distances are ahead of it. */
interface CabShape {
  paint: ModelColour;
  /** To the inside of the windscreen. */
  front: number;
  /** Lower and upper edge of the windscreen, below the eye. */
  sill: number;
  header: number;
  wheel: { ahead: number; below: number; radius: number };
  /** The passenger door beside the driver's view, from and to, ahead of the eye. */
  door?: [number, number];
  /** Centre of the mirror glasses below the eye. */
  mirrorBelow?: number;
}

const MIRROR = { width: 0.36, height: 0.2 };
/** Turn of the steering wheel per radian of road wheel, and at most. */
const WHEEL_RATIO = 8;
const MOST_TURN = 2.6;
/** The hands follow the rim only this far. */
const HAND_TURN = 0.45;
/** Where on the rim a hand rests, radians from the top. */
const HELD = 0.95;
const TILT = 0.6;
const FLOOR = 1.4;
const PEDAL = { below: 1.3, ahead: 0.6, travel: 0.12 };
/** Feet on the clutch, brake and accelerator, right of the driver. */
const PEDAL_AT = { clutch: -0.2, brake: 0.04, accelerator: 0.22 };
const LEVER = { x: -0.42, below: 0.62, ahead: 0.42, column: 0.08, row: 0.1 };

export function heavyCab(vehicle: Vehicle, shape: CabShape) {
  const { eye, width, gearControl: control } = vehicle;
  const { paint, front, sill, header, wheel, door, mirrorBelow = 0.08 } = shape;
  const half = width / 2;
  /** A point in the vehicle from a place right of the eye, below it and ahead. */
  const x = (right: number) => eye.right + right;
  const y = (below: number) => eye.height - below;
  const z = (ahead: number) => -(eye.ahead + ahead);
  const point = (right: number, below: number, ahead: number): [number, number, number] => [x(right), y(below), z(ahead)];
  const vector = (right: number, below: number, ahead: number) => new Vector3(...point(right, below, ahead));
  const back = -0.6;
  const mirrorAhead = front + (door ? 0.2 : 0.4);
  const mirrorX = half + 0.16;

  const cabin = new Group();
  cabin.name = `${vehicle.id}Cab`;

  const side = (p: Parts, s: 1 | -1, top: number, from: number, to: number): void => {
    p.box('interior', 0.05, FLOOR - top, to - from, s * (half - 0.03), y((FLOOR + top) / 2), z((from + to) / 2));
    p.box(paint, 0.07, 0.05, to - from, s * (half - 0.04), y(top), z((from + to) / 2));
  };

  cabin.add(mesh('shell', (p) => {
    p.box('dark', width - 0.1, 0.04, front - back, 0, y(FLOOR), z((front + back) / 2));
    // Below the screen, its two corner posts and the header above it.
    p.box('interior', width - 0.08, FLOOR - sill, 0.05, 0, y((FLOOR + sill) / 2), z(front));
    p.box(paint, width - 0.08, 0.05, 0.1, 0, y(sill), z(front - 0.03));
    p.box(paint, width - 0.06, 0.09, 0.07, 0, y(header), z(front - 0.02));
    const post = half < 1 ? 0.045 : 0.07;
    for (const s of [-1, 1]) p.bar('dark', [s * (half - 0.05), y(sill), z(front)], [s * (half - 0.07), y(header), z(front - 0.05)], post);
    side(p, 1, 0.55, back, front);
    if (door) {
      side(p, -1, 0.9, back, door[0]);
      side(p, -1, 0.9, door[1], front);
      for (const at of door) p.bar('dark', [-(half - 0.05), y(FLOOR), z(at)], [-(half - 0.05), y(header), z(at)], 0.07);
    } else side(p, -1, 0.55, back, front);
    for (const s of [-1, 1]) {
      const mx = s * mirrorX;
      p.bar('dark', [s * (half - 0.05), y(header + 0.08), z(front - 0.03)], [mx, y(mirrorBelow - 0.25), z(mirrorAhead + 0.02)], 0.025);
      p.bar('dark', [mx, y(mirrorBelow - 0.25), z(mirrorAhead + 0.02)], [mx, y(mirrorBelow), z(mirrorAhead + 0.03)], 0.025);
      p.box('dark', MIRROR.width + 0.04, MIRROR.height + 0.17, 0.03, mx, y(mirrorBelow + 0.065), z(mirrorAhead + 0.035));
      p.box('glass', MIRROR.width - 0.06, 0.09, 0.01, mx, y(mirrorBelow + 0.17), z(mirrorAhead + 0.012));
    }
    // Instrument box ahead of the wheel, its column, and the gate of the lever.
    const dash = Math.min(front - 0.04, wheel.ahead + wheel.radius + 0.12);
    p.box('interior', 0.56, 0.2, 0.1, x(-0.06), y(wheel.below + 0.14), z(dash));
    p.bar('dark', point(0, wheel.below, wheel.ahead), point(0, wheel.below + 0.4, wheel.ahead + 0.22), 0.06);
    p.box('dark', 0.36, 0.05, 0.36, x(LEVER.x), y(1.18), z(LEVER.ahead));
    p.box('interior', 0.3, 0.2, 0.34, x(LEVER.x), y(1.3), z(LEVER.ahead));
    if (vehicle.air) {
      const at = dash - 0.06;
      for (let i = 0; i <= 8; i++) {
        const angle = 2.2 - (i / 8) * 4.4;
        const low = (i / 8) * vehicle.air.full <= vehicle.air.warn;
        p.box(low ? 'red' : 'white', 0.01, low ? 0.026 : 0.018, 0.005, x(-0.2) + 0.065 * Math.sin(angle), y(wheel.below + 0.09) + 0.065 * Math.cos(angle), z(at), 0, 0, -angle);
      }
    }
  }));

  const movers = new Movers();
  const centre = vector(0, wheel.below, wheel.ahead);
  const axis = new Vector3(0, Math.cos(TILT - Math.PI / 2), -Math.sin(TILT - Math.PI / 2)).normalize();
  const upRim = new Vector3(0, Math.sin(TILT), -Math.cos(TILT));
  const across = new Vector3(1, 0, 0);
  /** The place on the rim at `angle` from the top, right positive. */
  const rim = (angle: number, out: Vector3): Vector3 =>
    out.copy(centre).addScaledVector(across, wheel.radius * Math.sin(angle)).addScaledVector(upRim, wheel.radius * Math.cos(angle));
  const origin = new Vector3();

  const wheelPart = movers.add((p) => {
    const at = (angle: number): [number, number, number] => rim(angle, origin).sub(centre).toArray();
    for (let i = 0; i < 16; i++) p.bar('tyre', at((i / 16) * Math.PI * 2), at(((i + 1) / 16) * Math.PI * 2), 0.034);
    for (const angle of [Math.PI / 2, -Math.PI / 2, Math.PI]) p.bar('dark', [0, 0, 0], at(angle), 0.028);
    p.box('silver', 0.09, 0.05, 0.07, 0, 0, 0, TILT - Math.PI / 2);
  });
  const hands = [-1, 1].map((s) => ({
    s,
    at: new Vector3(),
    elbow: vector(s * (wheel.radius + 0.05), wheel.below + 0.36, wheel.ahead - 0.15),
    palm: movers.add((p) => {
      p.ball('skin', 0.042, 0, 0, 0, [1.1, 0.9, 1]);
      for (let i = -1; i <= 1; i++) p.box('skin', 0.02, 0.022, 0.06, i * 0.023, 0.022, -0.018);
      p.box('skin', 0.022, 0.022, 0.045, -s * 0.042, -0.005, -0.015, 0, s * 0.5);
    }),
    arm: movers.add((p) => p.box('shirtSky', 0.055, 1, 0.055, 0, 0.5, 0)),
  }));
  const pivot = vector(LEVER.x, 1.15, LEVER.ahead);
  const knobAt = new Vector3();
  const stem = movers.add((p) => p.box('silver', 0.028, 1, 0.028, 0, 0.5, 0));
  const knob = movers.add((p) => p.ball('dark', 0.045, 0, 0, 0));
  const parking = movers.add((p) => {
    p.bar('silver', [0, 0, 0], [0, 0.3, 0], 0.025);
    p.box('red', 0.05, 0.07, 0.05, 0, 0.32, 0);
  });
  const parkingAt = vector(LEVER.x - 0.05, 1.1, 0.05);
  const feet = (['clutch', 'brake', 'accelerator'] as const).map((on) => ({
    on,
    at: new Vector3(),
    pad: movers.add((p) => p.box('silver', on === 'accelerator' ? 0.07 : 0.11, on === 'accelerator' ? 0.2 : 0.1, 0.03, 0, 0, 0, -0.6)),
  }));
  const shoes = [-1, 1].map((s) => ({
    s,
    at: new Vector3(),
    hip: vector(s * 0.12, 0.85, 0.02),
    shoe: movers.add((p) => p.box('dark', 0.11, 0.07, 0.25, 0, 0.05, 0.02, 0.35)),
    leg: movers.add((p) => p.box('dark', 0.11, 1, 0.11, 0, 0.5, 0)),
  }));
  const needleAt = vector(-0.2, wheel.below + 0.09, Math.min(front - 0.04, wheel.ahead + wheel.radius + 0.12) - 0.065);
  const needle = vehicle.air ? movers.add((p) => p.box('red', 0.009, 0.062, 0.006, 0, 0.028, 0)) : null;
  const ahead = new Vector3(0, 0, 1);
  const doorAt = new Vector3();
  const doorPart = door
    ? movers.add((p) => {
        const long = door[1] - door[0] - 0.1;
        p.box(paint, 0.04, 0.5, long, 0, -0.25, 0);
        p.box('cream', 0.05, 0.05, long, 0, 0.0, 0);
        p.box('cream', 0.05, 0.05, long, 0, eye.height - y(header + 0.1) - 0.9, 0);
        for (const s of [-1, 0, 1]) p.box('dark', 0.035, 0.9 - header, 0.035, 0, (0.9 - header) / 2, (s * long) / 2);
      })
    : null;
  cabin.add(movers.build('moving'));

  const glass = new MeshBasicMaterial({ color: MODEL_COLOURS.glass });
  const [left, right] = [-1, 1].map((s) => {
    const made = new Mesh(new PlaneGeometry(MIRROR.width, MIRROR.height), glass);
    made.position.set(s * mirrorX, y(mirrorBelow), z(mirrorAhead));
    made.rotation.y = Math.atan2(eye.right - s * mirrorX, mirrorAhead);
    cabin.add(made);
    return made;
  });
  cabin.userData.mirrors = { left, right };

  const pose = createCoachPose();
  const neutral = control.gate?.[0] ?? [0, 0];
  const goal = new Vector3();

  function update(state: PlayerState): void {
    cabin.position.set(state.x, state.y + state.heave, state.z);
    cabin.rotation.y = -state.heading;
    coachPose(state, control, pose);
    const angle = Math.max(-MOST_TURN, Math.min(MOST_TURN, state.steer * WHEEL_RATIO));
    movers.set(wheelPart, turned(centre, axis, -angle));

    const shifting = pose.leftHand.on === 'gear';
    goal.set(
      pivot.x + (pose.lever.column - neutral[0]!) * LEVER.column,
      y(LEVER.below),
      z(LEVER.ahead + (neutral[1]! - pose.lever.row) * LEVER.row),
    );
    knobAt.copy(goal);
    movers.set(stem, stretched(pivot, knobAt));
    movers.set(knob, moved(knobAt));
    movers.set(parking, turned(parkingAt, across, state.handbrake ? 0.45 : -0.35));

    for (const hand of hands) {
      if (hand.s < 0 && shifting) hand.at.copy(knobAt).y += 0.04;
      else rim(hand.s * HELD + Math.max(-HAND_TURN, Math.min(HAND_TURN, angle)), hand.at).y += 0.012;
      movers.set(hand.palm, moved(hand.at));
      movers.set(hand.arm, stretched(hand.elbow, hand.at));
    }

    const braking = pose.rightFoot.on === 'brake';
    for (const foot of feet) {
      const press = foot.on === 'clutch' ? pose.clutch : (foot.on === 'brake') === braking ? pose.rightFoot.press : 0;
      foot.at.set(x(PEDAL_AT[foot.on]), y(PEDAL.below + press * PEDAL.travel * 0.6), z(PEDAL.ahead + press * PEDAL.travel));
      movers.set(foot.pad, moved(foot.at));
    }
    for (const shoe of shoes) {
      const foot = feet[shoe.s < 0 ? 0 : braking ? 1 : 2]!;
      shoe.at.copy(foot.at);
      shoe.at.z += 0.05;
      movers.set(shoe.shoe, moved(shoe.at));
      movers.set(shoe.leg, stretched(shoe.at, shoe.hip));
    }

    if (needle !== null) movers.set(needle, turned(needleAt, ahead, 2.2 - 4.4 * Math.min(1, state.air / vehicle.air!.full)));
    if (doorPart !== null) {
      const [from, to] = door!;
      doorAt.set(-(half - 0.07), y(0.9), z((from + to) / 2 - (state.door === 'open' ? to - from : 0)));
      movers.set(doorPart, moved(doorAt));
    }
  }

  return { cabin, update };
}
