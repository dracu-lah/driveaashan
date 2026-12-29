/** Lines that stay until what they ask for is done, and the start in a car with gears, one control at a time. */
import type { Beat, TextKey } from '../../sim/types.ts';
import { isWarmup, type State } from './state.ts';
import type { HudValues } from './types.ts';

/** Said to a car at rest, and kept until it moves. */
const STAYS: ReadonlySet<TextKey> = new Set(['drive.press_to_go', 'level.1_1.release_go', 'level.1_1.same_order', 'level.1_1.gone', 'drive.drive_on', 'drive.more_forward']);
/** Those of them that ask for Go, which is lit. */
const ASKS_GO: ReadonlySet<TextKey> = new Set(['drive.press_to_go', 'level.1_1.release_go', 'level.1_1.gone', 'drive.drive_on', 'drive.more_forward']);
/** Lines that mean "move off now": a manual car is then taken through clutch, gear and accelerator. */
const MOVE_OFF: ReadonlySet<TextKey> = new Set([...ASKS_GO, 'drive.touch_to_start', 'drive.in_neutral']);

/** Opening lines that ask to drive at once, so Go stays lit. Under any other, the learner waits, looks or chooses first. */
export const GO_AT_ONCE: ReadonlySet<TextKey> = new Set(['drive.slide_to_steer', 'level.1_1.keep_line', 'road.to_post', 'lorry.full_climb', 'park.slope.up', 'park.slope.down']);
/** Opening lines that say to wait: the road runs on its own under them, with nothing touched. */
export const WAITS: ReadonlySet<TextKey> = new Set(['level.1_1.same_order', 'lorry.under_screen', 'lorry2.air', 'bus.air']);
/** Opening lines that ask for a control no beat lights. */
export const OPENING_GLOW: Partial<Record<TextKey, HudValues['glow']>> = { 'lorry.choose_top': 'holdSpeed', 'bus.hold_first': 'holdSpeed' };
/** A line that stays, with "Carry on", until it is read: the line held back behind it is said after. */
export const HELD_BACK: Partial<Record<TextKey, TextKey>> = { 'level.1_1.gone': 'level.1_1.mirrors_miss' };
/** What a stop is told. With the brake still held it is read before the clutch is asked for. */
const STOP_LINES: ReadonlySet<TextKey> = new Set(['drive.drive_on', 'drive.more_forward', 'drive.nice_stop', 'drive.bit_far']);
/** Seconds such a line stays over the brake. */
const STOP_SECONDS = 3;
/** A clutch squeezed by hand is not trodden on. */
const BY_HAND: Partial<Record<TextKey, TextKey>> = { 'gears.brake_clutch': 'gears.brake_clutch_hand', 'gears.clutch_now': 'gears.clutch_now_hand' };
/** Metres rolled back in a gear car that are warned of, and that rewind. */
const ROLL_WARN = 0.3;
const ROLL_REWIND = 1;

/** Metres a second from which the car has moved off. */
const AWAY = 1;
/** Metres a second under which a braked car with gears needs its clutch. */
const NEARLY_STOPPED = 2.5;
/** The lines that ask for the brake. */
const BRAKING: ReadonlySet<TextKey> = new Set(['drive.now_brake', 'drive.stop_here', 'gears.brake_clutch', 'gears.clutch_now']);
/** The pedal counts as fully down from here, and as fully up to here. */
const DOWN = 0.9;
const UP = 0.1;

/** A part's first words, said while the car still stands and nothing is touched. */
export function opening(beat: Beat | undefined): TextKey | null {
  if (!beat || !('after' in beat.when)) return null;
  const said = beat.do.find((action) => 'hint' in action);
  return said && 'hint' in said ? said.hint : null;
}

/** The beat whose tap is still waited for: the next one is chained to it and asks for a look or a signal. */
export function waitingStep(s: State): Beat | undefined {
  const { beats } = s.run.pass;
  const fired = s.run.world.beatsFired;
  const next = beats.findIndex(
    (beat, i) => beat.chain && !fired[i] && fired[i - 1] && ('look' in beat.when || 'signalled' in beat.when),
  );
  return next > 0 ? beats[next - 1] : undefined;
}

/** A part that opens on looks and signals: Go does nothing until the last of them is made. */
export function heldForLook(s: State): boolean {
  const { pass, world } = s.run;
  if (!pass.prompted || pass.start.kmh || Math.abs(world.player.speed) > AWAY) return false;
  const { beats } = pass;
  if (!beats[0] || !('after' in beats[0].when)) return false;
  let last = 0;
  for (let next = beats[1]; next?.chain && ('look' in next.when || 'signalled' in next.when); next = beats[last + 1]) last++;
  return last > 0 && !world.beatsFired[last];
}

/** How far a gear car has rolled back against its gear: told early, then judged. */
export function rollBack(s: State, dt: number): 'warn' | 'rewind' | null {
  const { player, config, vehicle } = s.run.world;
  const against = config.gearbox === 'manual' && vehicle.family !== 'twoWheeler' && player.selector !== 'R' && player.gear >= 0;
  if (!against || player.speed > 0.1) s.rolled = 0;
  else if (player.speed < 0) s.rolled -= player.speed * dt;
  if (s.rolled > ROLL_REWIND) return 'rewind';
  return s.rolled > ROLL_WARN && player.speed < 0 ? 'warn' : null;
}

export function keeps(s: State, key: TextKey): void {
  if (STAYS.has(key)) s.stays = key;
}

/** Puts a kept line back once nothing newer is said, and drops it when the car moves. */
export function keepLine(s: State): void {
  const { values, stays } = s;
  if (!stays) return;
  if (stays === 'level.1_1.same_order' && riderPassed(s)) {
    if (values.hint?.key === stays) values.hint = null;
    s.stays = 'drive.press_to_go';
    return;
  }
  if (Math.abs(s.run.world.player.speed) > AWAY) {
    if (values.hint?.key === stays) values.hint = null;
    s.stays = null;
    return;
  }
  values.hint ??= { key: stays };
  if (ASKS_GO.has(stays) && values.hint.key === stays) values.glow = 'accelerator';
}

/** Metres ahead of the car from which the one waited for has gone by. */
const GONE_BY = 8;

function riderPassed(s: State): boolean {
  const { player, actors } = s.run.world;
  const rider = actors.find((actor) => actor.id === 'rider');
  if (!rider) return false;
  return (rider.x - player.x) * Math.sin(player.heading) - (rider.z - player.z) * Math.cos(player.heading) > GONE_BY;
}

/** The next thing a manual car needs before it moves, with its control lit. */
export function need(s: State): 'clutch' | 'gear' | 'first' | 'throttle' | 'bite' | null {
  const { player } = s.run.world;
  const { clutch, throttle } = s.values;
  const down = clutch >= DOWN;
  if (player.gear === 0) return down ? 'gear' : 'clutch';
  // Moving off is in first: a higher gear left in from the stop is put right.
  if (player.gear > 1) return down ? 'first' : 'clutch';
  if (!down && (player.stalled || throttle < 0.2)) return 'clutch';
  if (throttle < 0.2) return 'throttle';
  return clutch > UP ? 'bite' : null;
}

const LIT = { clutch: 'clutch', gear: 'gearKnob', first: 'gearKnob', throttle: 'accelerator', bite: 'clutch' } as const;

/** Lines that ask for R from a car not yet in it. */
const ASKS_R: ReadonlySet<TextKey> = new Set(['park.guide.r', 'park.guide.past', 'drive.choose_r', 'drive.bay_behind']);
/** Metres a second backwards from which the car is under way in R. */
const BACKED = 0.15;

/** A gear car asked for R: the clutch first, and once R is in, the accelerator and the bite. */
export function manualReverse(s: State): void {
  const { values } = s;
  const { player, config, vehicle } = s.run.world;
  if ((s.phase !== 'ready' && s.phase !== 'driving') || config.gearbox !== 'manual' || vehicle.family === 'twoWheeler' || player.handbrake) {
    return void (s.reversing = null);
  }
  const key = values.hint?.key;
  if (player.gear >= 0) {
    if (Math.abs(player.speed) > AWAY || !key || (!ASKS_R.has(key) && key !== 'gears.r_clutch')) return;
    if (key !== 'gears.r_clutch') s.reversing = key;
    // Clutch down: the line that asked for R comes back.
    const down = values.clutch >= DOWN;
    values.hint = { key: down ? s.reversing! : 'gears.r_clutch' };
    values.glow = down ? 'gearKnob' : 'clutch';
  } else {
    if (player.speed < -BACKED) s.reversing = null;
    const step = s.reversing ? need(s) : null;
    if (!step || step === 'gear' || step === 'first') return;
    values.hint = { key: `gears.go_${step}` };
    values.glow = LIT[step];
  }
  s.cycle = [];
  s.glowUntil = s.hintUntil = s.run.world.time + 0.1;
}

export function manualStart(s: State): void {
  const { values } = s;
  const { world } = s.run;
  const { family } = world.vehicle;
  const geared = world.config.gearbox === 'manual' && (family === 'car' || family === 'threeWheeler');
  // Braking alone would stall a car with gears: the brake first, and the clutch just before it stops.
  const key0 = values.hint?.key;
  if (geared && key0 && BRAKING.has(key0)) {
    const late = Math.abs(world.player.speed) < NEARLY_STOPPED && Math.abs(world.player.speed) > 0.1;
    let key: TextKey = late ? 'gears.clutch_now' : 'gears.brake_clutch';
    // The first drive keeps its box in the words.
    if (!late && isWarmup(s)) key = 'gears.brake_box';
    values.hint = { key: (family === 'threeWheeler' && BY_HAND[key]) || key };
    values.glow = late ? 'clutch' : 'brake';
  }
  const standing = (s.phase === 'ready' || s.phase === 'driving') && Math.abs(world.player.speed) <= AWAY;
  if (!standing || !geared) {
    s.stopKey = null;
    return void (s.starting = false);
  }
  const key = values.hint?.key;
  if (key && STOP_LINES.has(key) && key !== s.stopKey) {
    s.stopKey = key;
    s.stopAt = world.time;
  }
  // The stop is seen to count before anything is asked of the other foot.
  if (s.stopKey && s.limbs.rear > 0 && world.time - s.stopAt < STOP_SECONDS) {
    values.hint = { key: s.stopKey };
    return;
  }
  if (key && MOVE_OFF.has(key)) s.starting = true;
  // Any other line, such as a look or the hand brake, comes first.
  if (!s.starting || world.player.handbrake || (key && !MOVE_OFF.has(key) && !key.startsWith('gears.go_'))) return;
  const step = need(s);
  if (!step) return;
  values.hint = { key: `gears.go_${step}` };
  values.glow = LIT[step];
  s.glowUntil = s.hintUntil = world.time + 0.1;
}
