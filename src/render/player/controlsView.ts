/**
 * The car's hands and feet: the gear lever in its gate on the left, the three
 * pedals on the right. Two-wheelers are in `bikeControls.ts`. Every pose is a `coachPose`; this keeps no clock.
 *
 * 2 draw calls. The panel behind it is `PANEL`; draw `scene` with `camera` into
 * a 168 x 104 corner, or any larger box of the same shape.
 */
import { Color, type OrthographicCamera, Scene } from 'three';
import type { GearControl } from '../../sim/types.ts';
import type { CoachPose, LimbControl } from '../../sim/vehicle/coach.ts';
import { createBikeControls } from './bikeControls.ts';
import { arm, box, flat, hand, hoop, INK, PANEL, panelCamera, pedal, type Piece, Rig, shoe, type Solid, span, tube, blob } from './limbs.ts';

export { PANEL };

/** Gate: x of the first column, y of the forward row, and the steps between them. */
const GATE = { x: 13, y: 76, dx: 18, dy: 24 };
/** Pad centres at rest, and how far full travel moves them. */
const PEDALS = { clutch: 85, brake: 119, accelerator: 152, y: 71, travel: 33, sink: 8 };
const WHEEL = { x: 66, y: 89 };
const FRONT = 30;
const ELBOW = { x: 74, y: -16 };

/** Strokes of a figure 7 wide and 11 high. */
const STROKES: Record<string, [w: number, h: number, x: number, y: number, rz?: number][]> = {
  a: [[7, 2, 0, 5]], b: [[2, 6, 2.5, 2.5]], c: [[2, 6, 2.5, -2.5]], d: [[7, 2, 0, -5]],
  e: [[2, 6, -2.5, -2.5]], f: [[2, 6, -2.5, 2.5]], g: [[7, 2, 0, 0]], h: [[2, 7, 1, -2.8, 0.6]],
};
const FIGURES: Record<number, string> = { [-1]: 'abefgh', 0: 'bcefh', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afedcg' };

export function figure(gear: number, x: number, y: number): Solid[] {
  return [...(FIGURES[gear] ?? '')].flatMap((key) =>
    STROKES[key].map(([w, h, dx, dy, rz]) => flat(INK.paper, w, h, x + dx, y + dy, 1, rz)),
  );
}

/** The values of the simulation a two-wheeler's picture needs beyond the coach pose. */
export interface RideState {
  front: number;
  rear: number;
  throttle: number;
  footDown: boolean;
}

export interface ControlsView {
  scene: Scene;
  camera: OrthographicCamera;
  /** `ride` moves a two-wheeler's brakes, throttle and foot; a car ignores it. */
  update(pose: CoachPose, ride?: RideState): void;
}

/** `longLever` is the bus's and lorry's: it reaches down to the floor. */
export function createControlsView(control: GearControl, { longLever = false } = {}): ControlsView {
  // No clutch or a hand clutch beside a foot gear lever: handlebars.
  if (control.layout === 'none' || control.layout === 'footAllDown' || control.layout === 'footOneDown') {
    return createBikeControls(control);
  }
  const gate = control.gate ?? { 0: [0, 1] };
  const slots = Object.entries(gate).map(([gear, [column, row]]) => ({ gear: Number(gear), column, row }));
  // Four columns, as a six-speed gate has, are set closer to stay clear of the pedals.
  const dx = slots.some((s) => s.column > 2) ? 13 : GATE.dx;
  const gx = (column: number): number => GATE.x + column * dx;
  const gy = (row: number): number => GATE.y - row * GATE.dy;
  const neutral = gate[0];
  const columns = slots.map((s) => s.column);
  const right = gx(Math.max(...columns));

  const marks: Solid[] = [
    box(INK.plate, right - GATE.x + 20, 100, 2, (GATE.x + right) / 2, 52, -14),
    box(INK.floor, 100, 18, 2, 120, 9, -30),
    flat(INK.slot, right - GATE.x + 5, 5, (GATE.x + right) / 2, gy(neutral[1]), -1),
  ];
  for (const { gear, column, row } of slots) {
    if (gear === 0) continue;
    marks.push(flat(INK.slot, 5, Math.abs(gy(row) - gy(neutral[1])) + 2.5, gx(column), (gy(row) + gy(neutral[1])) / 2, -1));
  }
  // The half clutch band, hatched, and the bottom part of the wheel.
  const half = PEDALS.y - PEDALS.travel / 2;
  for (const i of [-1, 0, 1]) marks.push(flat(INK.amber, 7, 1.8, PEDALS.clutch - 17, half + i * 4, -6, 0.6));
  marks.push(tube(INK.steel, [52, 103, 2], [66, 92, 2], 3.5), tube(INK.steel, [66, 92, 2], [80, 101, 2], 3.5));

  const rig = new Rig();
  rig.piece(marks);
  const figures = new Map(
    slots.filter((s) => s.gear !== 0).map((s) => [s.gear, rig.piece(figure(s.gear, gx(s.column), gy(s.row) + (s.row < neutral[1] ? 17 : -17)))]),
  );
  const path = [0, 1, 2].map(() => rig.piece([flat(INK.amber, 1, 1, 0.5, 0, 0)]));
  const target = rig.piece([hoop(INK.amber, 10, 13.5)]);
  const stem = rig.piece([tube(INK.silver, [0, 0, 0], [1, 0, 0], 3)]);
  const clutchPad = rig.piece(pedal({ width: 27, height: 22 }), 'clutchPad');
  const leftFoot = rig.piece(shoe('left'), 'leftFoot');
  const brakePad = rig.piece(pedal({ width: 27, height: 22 }), 'brakePad');
  const rightFoot = rig.piece(shoe('right'), 'rightFoot');
  const gasPad = rig.piece(pedal({ width: 21, height: 32 }), 'gasPad');
  const forearm = rig.piece(arm());
  const palm = rig.piece(hand(), 'palm');
  const knob = rig.piece([blob(INK.silver, 15, 15, 14, 0, 0, 8)], 'knob');
  const arrow = rig.piece([
    box(INK.paper, 6, 9, 3, 0, 4.5, 0),
    box(INK.paper, 13, 4.5, 3, -4, -2, 0, -0.75),
    box(INK.paper, 13, 4.5, 3, 4, -2, 0, 0.75),
  ]);
  const scene = new Scene();
  // Clears only the corner it is drawn into, under the scissor.
  scene.background = new Color(PANEL.colour);
  scene.add(rig.build());

  function press(piece: Piece, x: number, amount: number): void {
    piece.bone.position.set(x, PEDALS.y - amount * PEDALS.travel, -amount * PEDALS.sink);
  }

  function plate(piece: Piece, x: number, amount: number): void {
    press(piece, x, amount);
    piece.tint(amount > 0.04 ? INK.amber : undefined);
  }

  function footX(on: LimbControl): number {
    return on === 'brake' ? PEDALS.brake : on === 'clutch' ? PEDALS.clutch : PEDALS.accelerator;
  }

  /** The lever's way from one slot to another: out to the neutral line, across and in. */
  function way(from: number, to: number, shown: boolean): void {
    const a = gate[from] ?? neutral;
    const b = gate[to] ?? neutral;
    const line = gy(neutral[1]);
    const corners = [[gx(a[0]), gy(a[1])], [gx(a[0]), line], [gx(b[0]), line], [gx(b[0]), gy(b[1])]];
    path.forEach((piece, i) => {
      const [x1, y1] = corners[i];
      const [x2, y2] = corners[i + 1];
      span(piece, x1, y1, x2, y2);
      piece.bone.scale.y = shown && (x1 !== x2 || y1 !== y2) ? 4 : 0;
      if (!shown) piece.bone.scale.x = 0;
    });
    // In front of the hand; the shift undoes the view's lean at that depth.
    target.bone.position.set(corners[3][0] + 0.2 * FRONT, corners[3][1] + 0.3 * FRONT, FRONT);
    target.bone.scale.setScalar(shown ? 1 : 0);
    for (const [gear, piece] of figures) piece.tint(shown && gear === to ? INK.amber : undefined);
  }

  function update(pose: CoachPose): void {
    const braking = pose.part === null && pose.rightFoot.on === 'brake' && pose.rightFoot.press > 0;
    const hands = pose.leftHand.lit;
    const left = pose.leftFoot.lit;
    const rightLit = pose.rightFoot.lit || braking;
    const busy = hands || left || rightLit;
    const onBrake = pose.rightFoot.on === 'brake';

    plate(clutchPad, PEDALS.clutch, pose.clutch);
    plate(brakePad, PEDALS.brake, onBrake ? pose.rightFoot.press : 0);
    plate(gasPad, PEDALS.accelerator, onBrake ? 0 : pose.rightFoot.press);
    press(leftFoot, footX(pose.leftFoot.on), pose.leftFoot.press);
    press(rightFoot, footX(pose.rightFoot.on), pose.rightFoot.press);
    leftFoot.tint(busy && !left ? INK.dim : undefined);
    rightFoot.tint(busy && !rightLit ? INK.dim : undefined);

    const x = gx(pose.lever.column);
    const y = gy(pose.lever.row);
    knob.bone.position.set(x, y, 0);
    span(stem, gx(neutral[0]), longLever ? -8 : gy(neutral[1]), x, y, 3);
    way(pose.lever.from, pose.lever.to, pose.part === 'gear');
    const held = pose.leftHand.on === 'gear';
    const wristX = held ? x : WHEEL.x;
    const wristY = held ? y : WHEEL.y;
    palm.bone.position.set(wristX, wristY, 0);
    palm.tint(busy && !hands ? INK.dim : undefined);
    span(forearm, ELBOW.x, ELBOW.y, wristX + 4, wristY - 9, 10);
    forearm.bone.scale.x *= held ? 1 : 0;

    const pedalInUse = left || rightLit;
    const releasing = left && pose.lever.progress >= 1;
    arrow.bone.position.set(left ? PEDALS.clutch : footX(pose.rightFoot.on), 95, 4);
    arrow.bone.rotation.z = releasing ? Math.PI : 0;
    arrow.bone.scale.setScalar(pedalInUse ? 1 : 0);

    if (hands) rig.mark(palm, knob);
    else if (left) rig.mark(clutchPad, leftFoot);
    else if (rightLit) rig.mark(...(onBrake ? [brakePad, rightFoot] as const : [rightFoot, gasPad] as const));
    else rig.mark();
  }

  return { scene, camera: panelCamera(), update };
}
