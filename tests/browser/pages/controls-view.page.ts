/**
 * Test page only, never built into the game. Shows the car's five poses at
 * 168 x 104, a motorcycle pose made of the same parts, and the car view large.
 * `?t=0.65` shows one large frame of a change from 1 to 2 at that second.
 */
import { Color, type OrthographicCamera, Scene, WebGLRenderer } from 'three';
import type { GearControl, PlayerState, ShiftKind } from '../../../src/sim/types.ts';
import { CAR_CONTROL } from '../../../src/sim/vehicle/index.ts';
import { coachPose } from '../../../src/sim/vehicle/coach.ts';
import { createShift, scriptSeconds } from '../../../src/sim/vehicle/shift.ts';
import { createControlsView, PANEL } from '../../../src/render/player/controlsView.ts';
import { arm, box, footLever, grip, hand, handLever, INK, Rig, shoe, span } from '../../../src/render/player/limbs.ts';

/** The player `seconds` into a change from 1 to 2, or between changes in second. */
function player(seconds: number | null, throttle: number, brake: number, control: GearControl = CAR_CONTROL) {
  const shift = createShift();
  if (seconds === null) return { shift, gear: 2, throttle, brake } satisfies Partial<PlayerState>;
  const kind: ShiftKind = 'up';
  Object.assign(shift, { kind, from: 1, to: 2, t: seconds / scriptSeconds(control.scripts[kind]!) });
  return { shift, gear: 1, throttle, brake } satisfies Partial<PlayerState>;
}

const FRAMES = {
  rest: [null, 0, 0],
  clutchIn: [0.39, 0.8, 0],
  gear: [0.65, 0.8, 0],
  clutchOut: [1.35, 0.8, 0],
  brake: [null, 0, 0.8],
} as const satisfies Record<string, readonly [number | null, number, number]>;

const renderer = new WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.info.autoReset = false;

/** The extra small pass: one corner of the same picture. `x` and `y` are its top left, in CSS px. */
function drawCorner(scene: Scene, camera: OrthographicCamera, x: number, y: number, scale = 1): void {
  const [w, h] = [PANEL.width * scale, PANEL.height * scale];
  const bottom = innerHeight - y - h;
  const clear = renderer.getClearColor(new Color());
  renderer.setViewport(x, bottom, w, h);
  renderer.setScissor(x, bottom, w, h);
  renderer.setScissorTest(true);
  renderer.setClearColor(PANEL.colour);
  renderer.render(scene, camera);
  renderer.setClearColor(clear);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, innerWidth, innerHeight);
}

function label(text: string, x: number, y: number): void {
  const span = document.createElement('span');
  span.textContent = text;
  span.style.left = `${x}px`;
  span.style.top = `${y}px`;
  document.body.append(span);
}

/** A motorcycle's clutch lever and gear pedal, from the parts the car view uses. */
function motorcycle(seconds: number) {
  const control: GearControl = { layout: 'footOneDown', clutch: 'leftHand', scripts: CAR_CONTROL.scripts, up: [], down: [] };
  const pose = coachPose(player(seconds, 0.8, 0, control), control);
  const rig = new Rig();
  rig.piece([box(INK.floor, 168, 2, 2, 84, 50, -30)]);
  const bar = rig.piece(grip(52));
  const forearm = rig.piece(arm());
  const palm = rig.piece(hand());
  const lever = rig.piece(handLever(52));
  const pedal = rig.piece(footLever(52));
  const foot = rig.piece(shoe('left'));
  const scene = new Scene();
  scene.add(rig.build());
  bar.bone.position.set(56, 76, 0);
  lever.bone.position.set(92, 92, 4);
  lever.bone.rotation.z = Math.PI - 0.1 + pose.leftHand.press * 0.3;
  palm.bone.position.set(48, 80, 0);
  palm.bone.scale.setScalar(1.3);
  span(forearm, 6, 46, 52, 70, 12);
  const turn = -pose.leftFoot.press * 0.35;
  pedal.bone.position.set(148, 26, 0);
  pedal.bone.rotation.z = turn;
  foot.bone.position.set(148 - 52 * Math.cos(turn), 26 - 52 * Math.sin(turn) + 9, 0);
  foot.bone.rotation.z = -0.5;
  if (pose.leftHand.lit) rig.mark(palm, lever);
  else if (pose.leftFoot.lit) rig.mark(pedal, foot);
  return { scene, camera: createControlsView(CAR_CONTROL).camera };
}

const view = createControlsView(CAR_CONTROL);
const at = new URLSearchParams(location.search).get('t');
const cost: Record<string, { triangles: number; calls: number }> = {};

if (at !== null) {
  view.update(coachPose(player(Number(at), 0.8, 0), CAR_CONTROL));
  drawCorner(view.scene, view.camera, 8, 8, 4);
} else {
  Object.entries(FRAMES).forEach(([name, [seconds, throttle, brake]], i) => {
    const x = 8 + (i % 3) * 184;
    const y = 8 + Math.floor(i / 3) * 128;
    view.update(coachPose(player(seconds, throttle, brake), CAR_CONTROL));
    renderer.info.reset();
    drawCorner(view.scene, view.camera, x, y);
    cost[name] = { ...renderer.info.render };
    label(name, x, y + PANEL.height + 2);
  });
  const bike = motorcycle(0.65);
  drawCorner(bike.scene, bike.camera, 376, 136);
  label('motorcycle gear', 376, 242);
  const clutch = motorcycle(0.39);
  drawCorner(clutch.scene, clutch.camera, 560, 136);
  label('motorcycle clutch', 560, 242);
  view.update(coachPose(player(0.65, 0.8, 0), CAR_CONTROL));
  drawCorner(view.scene, view.camera, 8, 264, 4);
}
Object.assign(window, { cost });
document.body.dataset.ready = 'true';
