/** Lines that follow what the learner has done: backing into a yard bay, a hill start with gears, and "Press Hold". */
import { clutchShare } from '../../sim/vehicle/clutch.ts';
import type { TextKey } from '../../sim/types.ts';
import { manualReverse, need } from './guide.ts';
import type { State } from './state.ts';

/** Metres driven on from the start, away from the bay, that are warned of, and that rewind. */
const AWAY_WARN = 4;
const AWAY_REWIND = 12;
/** Metres a second from which the car is backing. */
const BACKING = 0.5;
/** Share of the clutch that holds an auto on the hill. */
const HOLDS = 0.25;
/** Seconds a line set here outlives the step, so that it goes once nothing sets it. */
const BRIEF = 0.1;

const HOLD_LINES: ReadonlySet<TextKey> = new Set(['lorry.choose_top', 'bus.hold_first']);
const HILL_GEARS: TextKey = 'auto.hill_start_gears';

const inPlay = (s: State): boolean => s.phase === 'ready' || s.phase === 'driving';
const toBay = (s: State): boolean => s.run.pass.ground?.shape === 'garage' && !s.run.reached;

function say(s: State, key: TextKey, glow: State['values']['glow']): void {
  s.values.hint = { key };
  s.values.glow = glow;
  s.cycle = [];
  s.glowUntil = s.hintUntil = s.run.world.time + BRIEF;
}

/** How far the car has been taken the wrong way from a bay it has not been in yet. */
export function awayFromBay(s: State): 'warn' | 'rewind' | null {
  if (s.phase !== 'driving' || !toBay(s)) return null;
  const { progress, pass, world } = s.run;
  const gone = progress.u - pass.start.s;
  if (gone > AWAY_REWIND) return 'rewind';
  return gone > AWAY_WARN && world.player.speed > 0 ? 'warn' : null;
}

/** "Choose R" with R lit until it is chosen, then "back in" until the car backs. */
function bay(s: State): void {
  if (!inPlay(s) || !toBay(s)) return void (s.bayWord = null);
  const { world, pass, level } = { world: s.run.world, pass: s.run.pass, level: s.run.world.level };
  const { player } = world;
  if (player.selector !== 'R') {
    s.bayWord = 'choose';
    const key = s.values.hint?.key === 'drive.bay_behind' ? 'drive.bay_behind' : 'drive.choose_r';
    return say(s, key, world.config.gearbox === 'manual' ? 'gearKnob' : 'gear');
  }
  if (!s.bayWord) return;
  const back: TextKey = level.id.startsWith('bus') ? 'bus.back_in' : 'lorry.back_in';
  if (player.speed > -BACKING) {
    s.bayWord = 'back';
    return say(s, back, null);
  }
  // Under way: the level's own word for R, such as the helper, takes over.
  s.bayWord = null;
  const own = pass.beats.find((beat) => 'selector' in beat.when)?.do.find((action) => 'hint' in action);
  s.values.hint = { key: own && 'hint' in own ? own.hint : back };
  s.hintUntil = world.time + 6;
}

/** The hill start with gears, in the order it is done: clutch, first, Go, the bite, then the hand brake. */
function hill(s: State): void {
  const { pass, world } = s.run;
  const { player, config, vehicle } = world;
  if (!inPlay(s) || config.gearbox !== 'manual' || !player.handbrake) return;
  if (!pass.beats.some((beat) => beat.do.some((action) => 'hint' in action && action.hint === HILL_GEARS))) return;
  const step = need(s);
  const holds = step === null || (step === 'bite' && clutchShare(s.values.clutch, vehicle.bite) >= HOLDS);
  if (holds) say(s, 'gears.go_handbrake', 'handbrake');
  else say(s, `gears.go_${step}`, step === 'gear' || step === 'first' ? 'gearKnob' : step === 'throttle' ? 'accelerator' : 'clutch');
}

/** "Press Hold" goes once Hold is on. */
function held(s: State): void {
  const { values } = s;
  if (!values.hint || !HOLD_LINES.has(values.hint.key) || !s.run.world.player.holdSpeed) return;
  values.hint = null;
  if (values.glow === 'holdSpeed') values.glow = null;
}

export function steps(s: State): void {
  held(s);
  bay(s);
  manualReverse(s);
  hill(s);
}
