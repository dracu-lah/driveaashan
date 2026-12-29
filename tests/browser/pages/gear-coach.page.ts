/**
 * Test page only, never built into the game: the HUD with the gear coach over a
 * stand-in road, joined the way the game joins it. `?lang=&hand=left&motion=on&box=manual&mode=`
 */
import { Color, PerspectiveCamera, Scene } from 'three';
import { createI18n, type Lang } from '../../../src/app/i18n.ts';
import { openSave } from '../../../src/app/save.ts';
import { createInput, type Input } from '../../../src/input/index.ts';
import { createControlsView } from '../../../src/render/player/controlsView.ts';
import { createRenderer } from '../../../src/render/renderer.ts';
import type { Gearbox, ShiftKind } from '../../../src/sim/types.ts';
import { CAR_CONTROL } from '../../../src/sim/vehicle/index.ts';
import { createShift } from '../../../src/sim/vehicle/shift.ts';
import { CAR_AUTOMATIC, CAR_MANUAL, createUi, type CoachFrame, type HudState, type Ui, type UiEvent } from '../../../src/ui/index.ts';

export interface Drive {
  kind?: ShiftKind | null;
  from?: number;
  to?: number;
  t?: number;
  count?: number;
  gear?: number;
  throttle?: number;
  brake?: number;
  rpm?: number;
  flags?: Partial<CoachFrame>;
  hud?: Partial<HudState>;
}

declare global {
  interface Window {
    ui: Ui;
    input: Input;
    events: UiEvent[];
    save: ReturnType<typeof openSave>;
    coachDrive(patch: Drive): void;
  }
}

const query = new URLSearchParams(location.search);
const save = openSave();
const { settings } = save.data;
settings.leftHanded = query.get('hand') === 'left';
settings.reducedMotion = query.get('motion') === 'on' ? 'on' : 'off';
settings.gearCoach = (query.get('mode') ?? 'learning') as typeof settings.gearCoach;
const gearbox = (query.get('box') ?? 'auto') as Gearbox;

window.save = save;
window.events = [];
window.input = createInput();
window.ui = createUi(document.querySelector('#ui')!, {
  i18n: createI18n((query.get('lang') ?? 'en') as Lang),
  settings,
  input: window.input,
  on: (event) => window.events.push(event),
  controls: gearbox === 'manual' ? CAR_MANUAL : CAR_AUTOMATIC,
  coached: () => save.data.coached,
});

const hud: HudState = { time: 0, kmh: 24, steer: 0, throttle: 0, selector: 'D', gear: 1, indicator: 'off', hint: null };
const player = { shift: createShift(), gear: 1, throttle: 0.6, brake: 0, rpm: 2400 };
const frame: CoachFrame = { player, control: CAR_CONTROL, gearbox };

window.coachDrive = (patch) => {
  const { kind, from, to, t, count, gear, throttle, brake, rpm, flags, hud: shown } = patch;
  Object.assign(player.shift, JSON.parse(JSON.stringify({ kind, from, to, t, count })));
  Object.assign(player, JSON.parse(JSON.stringify({ gear, throttle, brake, rpm })));
  Object.assign(frame, flags);
  window.ui.hud.update(Object.assign(hud, { gear: player.gear }, shown));
  window.ui.coach.update(frame);
};

const renderer = createRenderer(document.querySelector('canvas')!);
const road = new Scene();
road.background = new Color(0xa9c4d6);
const camera = new PerspectiveCamera();
const controls = createControlsView(CAR_CONTROL);
const resize = (): void => renderer.resize(innerWidth, innerHeight);
addEventListener('resize', resize);
resize();
const draw = (): void => {
  renderer.draw(road, camera);
  const coach = window.ui.coach.view();
  if (coach.visible) {
    controls.update(coach.pose);
    renderer.inset(controls.scene, controls.camera, coach.rect!);
  }
  requestAnimationFrame(draw);
};
window.coachDrive({});
draw();

void document.fonts.ready.then(() => (document.body.dataset.ready = 'true'));
