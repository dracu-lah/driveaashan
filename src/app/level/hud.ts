/** What the HUD shows: the numbers, the lines, the lit and the offered controls. */
import type { DriveInput, TextKey } from '../../sim/types.ts';
import { FADE_FROM } from '../../sim/vehicle/heavy.ts';
import { gearAdvice } from '../../sim/vehicle/shift.ts';
import { steerInputFor } from '../../sim/vehicle/steering.ts';
import { loadedVehicle } from '../../sim/vehicle/threeWheeler.ts';
import { tipShare } from '../../sim/vehicle/tip.ts';
import type { Aside } from '../company.ts';
import { levelControls } from '../controls.ts';
import { manualStart } from './guide.ts';
import { isWarmup, rides, type State } from './state.ts';
import { steps } from './steps.ts';

const HINT_SECONDS = 6;
/** Steps each of two controls asked together is lit for. */
const EACH_SIDE = 30;

export function push(s: State): void {
  const { values, view } = s;
  manualStart(s);
  steps(s);
  lightShift(s);
  values.away = s.phase === 'done' && (view === 'reveal' || view === 'top');
  if (s.cycle.length) values.glow = s.cycle[Math.floor(s.ticks / EACH_SIDE) % s.cycle.length]!;
  s.options.screens.hud.update(values);
}

/** A gear change that is advised lights the clutch, then the knob. */
function lightShift(s: State): void {
  const { values } = s;
  const { advice } = values;
  if ((advice !== 'gears.shiftUp' && advice !== 'gears.tooHigh') || values.hint || values.glow || s.cycle.length) return;
  if (s.run.world.vehicle.family !== 'car') return;
  values.glow = values.clutch < 0.9 ? 'clutch' : 'gearKnob';
  s.glowUntil = s.run.world.time;
}

export function hint(s: State, key: TextKey | null, seconds = HINT_SECONDS): void {
  s.values.hint = key ? { key } : null;
  s.hintUntil = s.run.world.time + seconds;
}

export function aside(s: State, line: Aside | undefined): void {
  if (!line) return;
  s.values.aside = line;
  s.asideUntil = s.run.world.time + HINT_SECONDS;
}

export function lightMirrors(s: State, until: number): void {
  s.cycle = ['leftMirror', 'rightMirror'];
  s.glowUntil = until;
  s.learned.add('leftMirror').add('rightMirror');
  offerControls(s);
}

export function offerControls(s: State): void {
  const { values } = s;
  const { world } = s.run;
  values.signals = levelControls(world.level, world.config.gearbox).now.includes('signalLeft');
  // A ride's HUD is made for it, so it hides nothing.
  if (s.options.ride || rides(s)) return void (values.controls = undefined);
  const { now, later } = levelControls(world.level, world.config.gearbox);
  values.controls = [...now, ...later.filter((id) => s.learned.has(id))];
}

/** The HUD's numbers from the world and the input of this step. */
export function read(s: State, drive: DriveInput | null): void {
  const { values, limbs } = s;
  const { world } = s.run;
  values.time = world.time;
  values.kmh = world.player.speed * 3.6;
  values.steer = drive?.steer ?? 0;
  values.road = steerInputFor(world.vehicle, world.player.steer, world.player.speed);
  values.throttle = drive?.throttle ?? 0;
  values.selector = world.player.selector;
  // A drive being watched shows the gear it was recorded in.
  values.gear = world.config.gearbox === 'auto' && !s.shown ? 0 : world.player.gear;
  values.indicator = world.player.indicator;
  values.clutch = drive?.clutch ?? 0;
  values.stalled = world.player.stalled;
  const advice = world.config.gearbox === 'manual' ? gearAdvice(world.player, world.vehicle) : null;
  // The first lessons teach no gear change, and no advice comes between lines about braking.
  const early = isWarmup(s) || world.level.id === '1.1' || (drive?.brake ?? 0) > 0;
  values.advice = early && advice !== 'gears.clutchFirst' ? null : advice;
  // A rolling start shows its speed.
  values.ready = s.phase === 'ready' && Math.abs(world.player.speed) < 0.1;
  values.viewLocked = world.camera.locked;
  if (world.vehicle.family === 'threeWheeler') {
    const { player } = world;
    const vehicle = loadedVehicle(world.vehicle, player.load);
    values.tip = Math.sign(player.steer) * tipShare(vehicle, player.speed, player.steer, player.brake * vehicle.brake);
    values.lifted = Math.abs(player.lift) > 0.01;
  }
  if (world.vehicle.family === 'heavy') {
    const { player, vehicle } = world;
    values.heavy = {
      air: vehicle.air && player.air,
      airFull: vehicle.air?.full ?? 0,
      airWarn: vehicle.air?.warn ?? 0,
      hot: player.heat > FADE_FROM,
      door: player.door,
      holdSpeed: player.holdSpeed,
      gear: player.holdSpeed ? player.gear : 0,
    };
  }
  limbs.front = drive?.frontBrake ?? 0;
  limbs.rear = drive?.brake ?? 0;
  limbs.throttle = world.player.throttle;
  limbs.footDown = world.player.footDown;
  if (!drive) limbs.look = null;
  else if (drive.look) limbs.look = drive.look;
}
