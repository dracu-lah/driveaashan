/**
 * Judges a clutch drill: how far the car rolled back, which word the
 * instructor says, and when the drill is done. Call `step` after each step of
 * the simulation.
 */
import type { Drill, DriveInput, TextKey } from './types.ts';
import { biteFeel, clutchShare } from './vehicle/clutch.ts';
import type { Sim } from './world.ts';

/** Under this speed the car stands. */
const STANDING = 0.05;
/** Feel at which the bite counts as found. */
export const AT_BITE = 0.5;
/** Seconds of half clutch that wear it: moving, and held on a slope with no brake. */
const RIDING_MOVING = 8;
const RIDING_HELD = 12;
/** The clutch is past its bite from this share of it, once it no longer slips: the pedal need not be right up. */
const TAKEN_UP = 0.25;
const SLIPPING = 0.2;
/** m/s from which the car has moved on from a bump or a roll back. */
const MOVED_ON = 0.5;
/** Metres gone before a stop counts as one of the crawl's. */
const STOP_AFTER = 3;

export const DRILL_LINES = [
  'drill.stalled', 'drill.rolled', 'drill.early_handbrake', 'drill.foot_only', 'drill.riding', 'drill.too_fast',
  'drill.low_gear', 'drill.touched', 'drill.bite_found', 'drill.good', 'drill.again_rolled',
] as const;

export interface DrillState {
  /** The last word, or null. */
  line: TextKey | null;
  /** Furthest it has rolled back, centimetres. */
  rolledCm: number;
  stops: number;
  stalls: number;
  done: boolean;
  /** Done within every limit. */
  good: boolean;
}

export function createDrill(drill: Drill, sim: Sim) {
  const { world, progress, pass } = sim;
  const footOnly = drill.footOnly?.includes(pass.id) ?? false;
  const limit = drill.rolledCm ?? 30;
  const state: DrillState = { line: null, rolledCm: 0, stops: 0, stalls: 0, done: false, good: false };
  const start = progress.u;
  let peak = start;
  let low = start;
  let held = 0;
  let riding = 0;
  let lastStop = start;
  let handbrakeOn = drill.handbrake?.includes(pass.id) ?? false;
  let early = false;
  let used = false;

  function finish(line: TextKey, good: boolean): void {
    state.done = true;
    state.good = good;
    state.line = line;
  }

  return {
    state,
    step(input: DriveInput, dt: number): DrillState {
      if (state.done) return state;
      const { player } = world;
      const { u } = progress;
      const speed = Math.abs(player.speed);
      const feel = biteFeel(player, world.vehicle);

      // Rolled back from the furthest point reached, while a forward gear or none is in.
      if (player.gear >= 0) {
        if (u > peak) peak = low = u;
        else if (u < low) low = u;
        const cm = Math.round((peak - low) * 100);
        if (cm > state.rolledCm) {
          if (state.rolledCm < limit && cm >= limit) state.line = early ? 'drill.early_handbrake' : 'drill.rolled';
          state.rolledCm = cm;
        }
      }
      if (handbrakeOn && !input.handbrake) early = feel < AT_BITE;
      handbrakeOn = input.handbrake;
      if (footOnly && input.handbrake) {
        used = true;
        state.line = 'drill.foot_only';
      }

      for (const event of world.events) {
        if (event.type === 'stall') {
          state.stalls++;
          state.stops = 0;
          state.line = 'drill.stalled';
        } else if (event.type === 'contact') state.line = 'drill.touched';
      }

      const slipping = feel > 0.2 && (speed > STANDING || (!input.handbrake && input.brake === 0));
      riding = slipping ? riding + dt : 0;
      if (riding >= (speed > STANDING ? RIDING_MOVING : RIDING_HELD)) state.line = 'drill.riding';
      if (drill.maxKmh && speed * 3.6 > drill.maxKmh) {
        state.line = 'drill.too_fast';
        state.stops = 0;
      }
      if (drill.goal === 'climb' && player.gear > 2) state.line = 'drill.low_gear';
      if ((state.line === 'drill.touched' || state.line === 'drill.rolled') && player.speed > MOVED_ON) state.line = null;

      const gone = u - start;
      const clutchUp = player.gear > 0 && !player.stalled && clutchShare(player.clutch, world.vehicle.bite) >= TAKEN_UP && feel < SLIPPING;
      if (drill.goal === 'bite') {
        held = player.gear === 1 && speed < STANDING && feel >= AT_BITE ? held + dt : 0;
        if (held >= drill.hold!) finish('drill.bite_found', true);
      } else if (drill.goal === 'crawl') {
        if (speed === 0 && u - lastStop >= STOP_AFTER) {
          lastStop = u;
          state.stops++;
        }
        if (state.stops >= drill.stops! && gone >= drill.metres!) finish('drill.good', true);
      } else if (gone >= drill.metres! && clutchUp) {
        const good = drill.goal !== 'hillStart' || (state.rolledCm < limit && !used);
        finish(good ? 'drill.good' : used ? 'drill.foot_only' : 'drill.again_rolled', good);
      }
      return state;
    },
  };
}
