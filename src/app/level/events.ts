/** What the world asks of the HUD on a step: its own events, and why the car does not move. */
import type { DriveInput, Glow, LookTarget, TextKey } from '../../sim/types.ts';
import { DT } from '../../sim/world.ts';
import { LATER } from '../controls.ts';
import { stuck } from '../stuck.ts';
import { HELD_BACK, keeps, waitingStep } from './guide.ts';
import { hint, lightMirrors, offerControls } from './hud.ts';
import { mistook } from './mistake.ts';
import type { State } from './state.ts';
import { beginStop } from './stop.ts';
import type { HudValues } from './types.ts';

const GLOW_SECONDS = 4;
/** Seconds Go is held with nothing moving before it is said why. */
const STUCK_AFTER = 0.5;
const GLOWS: Partial<Record<Glow, HudValues['glow']>> = {
  brake: 'brake',
  signalLeft: 'signalLeft',
  beam: 'beam',
  horn: 'horn',
  mirror: 'roadMirror',
  handbrake: 'handbrake',
  gear: 'gear',
  insideMirror: 'insideMirror',
  leftMirror: 'leftMirror',
  rightMirror: 'rightMirror',
};
/** Lines that speak of a part a two-wheeler does not have, and what it is told in their place. */
const ON_TWO_WHEELS: Partial<Record<TextKey, TextKey>> = {
  'town.check_line': 'town.check_line_two',
  'town.gate_shut': 'town.gate_shut_two',
};
/** The way back, said until the car is in D again, and the point of a part, until it is read. */
const UNTIL_QUIET: ReadonlySet<TextKey> = new Set(['road.creep_back', 'level.1_1.mirrors_miss']);
/** Lines that name the inside mirror before the brake: the lights go in that order. */
const MIRROR_FIRST: ReadonlySet<TextKey> = new Set(['hump.brake_before']);
const BUTTONS = { brake: 'brake', handbrake: 'handbrake', leftShoulder: 'lookLeft', rightShoulder: 'lookRight' } as const;

const said = ({ run }: State, key: TextKey): TextKey =>
  (run.world.vehicle.family === 'twoWheeler' && ON_TWO_WHEELS[key]) || key;

/** At a rail line with no gate the words stay, and the button for the next step is lit. */
function railCheck(s: State): void {
  const { values, run } = s;
  const want = run.pass.prompted ? run.town.crossings.wants() : null;
  if (!want) return;
  if (want === 'forward' || want === 'train') {
    const key = want === 'forward' ? 'town.move_up' : 'town.train_wait';
    if (values.hint?.key !== key) hint(s, key);
    s.hintUntil = run.world.time + 2 * DT;
    if (want === 'forward') {
      values.glow = 'accelerator';
      s.glowUntil = run.world.time + 2 * DT;
    }
    return;
  }
  if (!values.hint) hint(s, said(s, 'town.check_line'));
  point(s, want);
}

/** At a gate the words last as long as they are true, with the button for the next step lit. */
function gateCheck(s: State): void {
  const { values, run } = s;
  const gate = run.pass.prompted ? run.town.crossings.atGate() : null;
  if (!gate) return;
  const key = said(s, gate.open ? 'town.gate_open' : 'town.gate_shut');
  if (values.hint?.key !== key) hint(s, key);
  s.hintUntil = run.world.time + 2 * DT;
  if (gate.want) point(s, gate.want);
}

/** Lit until the first step that no longer asks for it. */
function point(s: State, want: keyof typeof BUTTONS): void {
  s.values.glow = BUTTONS[want];
  s.cycle = [];
  s.glowUntil = s.run.world.time + 2 * DT;
}

export function events(s: State): void {
  const { values, run } = s;
  const { world } = run;
  for (const event of world.events) {
    if (event.type === 'hint') {
      // No praise for the speed after something was hit.
      const hit = world.level.rules.some((r, i) => r.type === 'contact' && world.ruleStates[i]?.fired);
      if (hit && event.text === 'hump.slow_enough') continue;
      // Nor for a stop that killed the engine.
      if (world.player.stalled && event.text === 'drive.nice_stop') continue;
      if (HELD_BACK[event.text] && values.hint?.key === HELD_BACK[event.text] && s.phase === 'driving') {
        s.heldBack = event.text;
        values.offer = 'carryOn';
        continue;
      }
      hint(s, said(s, event.text), UNTIL_QUIET.has(event.text) ? Infinity : undefined);
      keeps(s, event.text);
    }
    else if (event.type === 'doubleStop' && event.stage === 'brake') beginStop(s);
    else if (event.type === 'mistake') mistook(s, event.mistake);
    else if (event.type === 'action') {
      const { action } = event;
      if ('glow' in action) light(s, action.glow);
      else if ('quiet' in action) hint(s, null);
      else if ('view' in action) s.chosenView = null;
    }
  }
  // A car that drives off has read it.
  if (s.heldBack && Math.abs(world.player.speed) > AWAY) sayHeldBack(s);
  gateCheck(s);
  railCheck(s);
  // A step's line and light stay until its tap is made.
  const step = waitingStep(s);
  if (!step) return;
  for (const action of step.do) {
    if ('hint' in action && !values.hint) hint(s, action.hint);
    else if ('glow' in action && !values.glow && !s.cycle.length) light(s, action.glow);
  }
}

export function sayHeldBack(s: State): void {
  if (!s.heldBack) return;
  hint(s, s.heldBack);
  keeps(s, s.heldBack);
  s.heldBack = null;
  s.values.offer = null;
}

/** Metres a second from which the car has moved off. */
const AWAY = 1;
/** Seconds two looks asked together stay lit, if they are not made. */
const BOTH_SECONDS = 10;
const SHOULDERS = { leftShoulder: 'lookLeft', rightShoulder: 'lookRight' } as const;

/**
 * The look buttons: the one side the next step waits for, else left then right,
 * each until it is tapped. The danger may come from either.
 */
function lightLooks(s: State): void {
  const step = waitingStep(s) ?? s.run.pass.beats[0];
  const next = step && s.run.pass.beats[s.run.pass.beats.indexOf(step) + 1];
  const side = next?.chain && 'look' in next.when ? next.when.look : null;
  const one = side === 'leftShoulder' || side === 'rightShoulder' ? SHOULDERS[side] : null;
  s.cycle = one ? [one] : ['lookLeft', 'lookRight'];
  s.values.glow = s.cycle[0]!;
  s.glowUntil = s.run.world.time + (one ? GLOW_SECONDS : BOTH_SECONDS);
}

/** A tapped button of a pair goes out, and the other stays. */
export function looked(s: State, look: LookTarget | null | undefined): void {
  // Lights asked for before moving off go out with the car.
  if (s.glowUntil === Infinity && Math.abs(s.run.world.player.speed) > AWAY) {
    s.values.glow = null;
    s.cycle = [];
    s.glowUntil = 0;
  }
  if (!look) return;
  const button = look === 'leftShoulder' ? 'lookLeft' : look === 'rightShoulder' ? 'lookRight' : look;
  // A tapped button goes out at once.
  if (!s.cycle.length && s.values.glow === button) s.values.glow = null;
  if (button === 'insideMirror' && s.values.hint && MIRROR_FIRST.has(s.values.hint.key)) {
    s.values.glow = 'brake';
    s.glowUntil = s.run.world.time + GLOW_SECONDS;
  }
  if (!s.cycle.includes(button as HudValues['glow'])) return;
  s.cycle = s.cycle.filter((id) => id !== button);
  if (!s.cycle.length) s.values.glow = null;
}

export function light(s: State, asked: Glow): void {
  const { values, run, learned } = s;
  const { world } = run;
  // The yard is on the left, so its signal is the left one.
  const signal = run.pass.yard ? 'signalLeft' : 'signalRight';
  let glow = asked === 'signal' ? signal : (GLOWS[asked] ?? null);
  // A brake that is already off is not to be tapped.
  if (glow === 'handbrake' && !world.player.handbrake) glow = null;
  s.cycle = [];
  s.glowUntil = world.time + GLOW_SECONDS;
  if (glow === 'brake' && values.hint && MIRROR_FIRST.has(values.hint.key)) glow = 'insideMirror';
  if (asked === 'look') lightLooks(s);
  else if (asked === 'mirrors' || (glow === 'roadMirror' && !values.roadMirror)) lightMirrors(s, s.glowUntil);
  else {
    values.glow = glow;
    if (glow && LATER.includes(glow)) {
      learned.add(glow);
      offerControls(s);
    }
  }
}

const STUCK_LINES: ReadonlySet<TextKey> = new Set(['drive.handbrake_on', 'drive.in_neutral', 'gears.stalled', 'gears.stalled_bars', 'gears.air_wait']);

/** Go held and nothing moving: the reason is said and its control is lit. */
export function tellStuck(s: State, controls: DriveInput): void {
  const { values } = s;
  const { world } = s.run;
  const air = world.vehicle.family === 'heavy' ? world.vehicle.air : undefined;
  const held = stuck(world.player, world.config.gearbox, controls.throttle, {
    airLow: !!air && world.player.air < air.warn,
    // Two and three wheels squeeze their clutch.
    bars: world.vehicle.family === 'twoWheeler' || world.vehicle.family === 'threeWheeler',
  });
  s.stuckFor = held ? s.stuckFor + DT : 0;
  if (held && s.stuckFor > STUCK_AFTER) {
    hint(s, held.line);
    s.cycle = [];
    values.glow = held.glow === 'gear' && world.config.gearbox === 'manual' ? 'gearKnob' : held.glow;
    s.glowUntil = world.time + GLOW_SECONDS;
  } else if (values.hint && STUCK_LINES.has(values.hint.key)) {
    if (!held) values.hint = null;
  }
}
