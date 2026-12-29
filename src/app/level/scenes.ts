/** Putting a scene of the level on the road, and starting it again. */
import { pathU } from '../../sim/path.ts';
import { createSim } from '../../sim/world.ts';
import { LATER } from '../controls.ts';
import { copy } from '../snapshot.ts';
import { light } from './events.ts';
import { GO_AT_ONCE, keeps, opening, OPENING_GLOW } from './guide.ts';
import { hint, lightMirrors, offerControls, read } from './hud.ts';
import { isWarmup, type State } from './state.ts';

/** A part taken again after one of these shows where the looks are. */
const LOOK_RULES: ReadonlySet<string> = new Set(['noLook', 'noShoulderLook', 'reversedWithoutLook', 'movedIntoRoadUser']);

/** The player's own car and settings, or those the drive to be shown was recorded with. */
export const settings = ({ shown, assisted, options }: State) => ({
  gearbox: shown ? ('auto' as const) : (options.ride?.gearbox ?? options.gearbox?.() ?? 'auto'),
  pathHelp: shown?.pathHelp ?? (options.ride?.free ? 'off' : options.pathHelp?.()) ?? 'full',
  assisted: shown ? false : assisted,
});

/** The scene at rest at its start or restart pose, until the player touches something. */
export function hold(s: State, rolling = false): void {
  const { options, values, run } = s;
  const { input, recorder, screens, sound, ride } = options;
  const lookAgain = !!s.mistake && LOOK_RULES.has(s.mistake.rule);
  s.phase = 'ready';
  s.stuckFor = 0;
  s.cycle = [];
  // What was noted on an attempt is not held against the next one.
  s.noted = [];
  s.heldBack = null;
  s.steerAsked = false;
  s.rolled = 0;
  s.stopKey = null;
  s.moved = false;
  s.boxed = false;
  s.rested = 0;
  s.mistake = null;
  s.again = null;
  s.timer = 0;
  s.stopped = 0;
  s.stopScene = null;
  s.deck?.reset();
  s.chosenView = null;
  // A rolling car keeps the pedal that is held.
  if (!rolling) input.reset(run.pass.handbrake);
  options.coach?.start(run);
  recorder.clear();
  s.reveal.reset();
  offerControls(s);
  screens.close();
  screens.hud.reset();
  sound?.stop();
  s.view = run.pass.camera[0]?.view ?? 'tilted';
  values.glow = null;
  values.offer = null;
  values.aside = undefined;
  s.stays = null;
  s.starting = false;
  // A car already moving is not told how to move off.
  const invite = run.pass.start.kmh ? 'drive.rolling' : 'drive.touch_to_start';
  hint(s, ride && run.world.vehicle.family === 'twoWheeler' ? 'ride.handlebar' : isWarmup(s) ? 'drive.press_to_go' : s.index > 0 && !run.pass.start.kmh ? (run.pass.handbrake ? null : 'drive.press_to_go') : invite, Infinity);
  if (values.hint?.key === 'drive.press_to_go') values.glow = 'accelerator';
  // What has to be done before moving off is said before Go.
  const first = opening(run.pass.beats[0]);
  if (first) {
    hint(s, first, Infinity);
    if (!run.pass.prompted) s.stays = first;
    // Go lit under "look" or "wait" would be followed before the words are read.
    if (!GO_AT_ONCE.has(first)) values.glow = null;
    if (OPENING_GLOW[first]) values.glow = OPENING_GLOW[first];
    // And lit, so the screen is never a line with nothing to do about it.
    for (const action of run.pass.beats[0]!.do) if ('glow' in action) light(s, action.glow);
    s.glowUntil = Infinity;
  } else if (values.hint?.key === 'drive.press_to_go') {
    // A tap or a slide is not moving off: the line stays until the car does.
    keeps(s, 'drive.press_to_go');
  }
  if (lookAgain) lightMirrors(s, Infinity);
  copy(s.before, run.world.player, run.world.actors);
  copy(s.after, run.world.player, run.world.actors);
  read(s, null);
}

/** A fresh simulation of the scene at `s.index`, and its road on the stage. */
export function build(s: State, rolling = false): void {
  const { options } = s;
  const { ride, stage } = options;
  const scene = options.scenes[s.index]!;
  const roads = Object.fromEntries(scene.level.roads.map((id) => [id, options.roads[id]!]));
  const run = (s.run = createSim(
    {
      levelId: scene.level.id, pass: scene.pass, variant: scene.variants[s.variant]!, seed: 1,
      vehicle: ride?.vehicle ?? options.vehicle ?? scene.level.defaults.vehicle, ...settings(s),
    },
    scene.level,
    roads,
    options.coach?.sim(),
  ));
  // Only the first drive ends in its box; a level's passes end where its data says.
  const box = scene.level.id === 'warmup' ? scene.level.props.find((p) => p.type === 'stopBox') : undefined;
  s.boxU = box ? pathU(run.path, box.piece, box.s) : NaN;
  s.values.roadMirror = scene.level.props.some(
    (p) => p.type === 'roadMirror' && (!p.passes || p.passes.includes(scene.pass)),
  );
  stage.load(run);
  hold(s, rolling);
}

export function load(s: State, next: number, rolling = false): void {
  s.index = next;
  if (next === 0) s.deck?.newDrive();
  if (next <= s.first) {
    s.runs = [];
    s.met = null;
  }
  if (next === 0) s.learned.clear();
  // The first guided pass teaches them; a later scene starts with them.
  else if (next > s.first) for (const id of LATER) s.learned.add(id);
  s.rewinds = 0;
  s.why = undefined;
  s.noted = [];
  s.afterReveal = null;
  s.assisted = false;
  s.variant = s.options.draw?.(s.options.scenes[next]!.variants.length) ?? 0;
  s.shown = null;
  build(s, rolling);
}

/** On into the next scene with no tap; what this one had to say goes along. */
export function rollOn(s: State, line: Parameters<typeof hint>[1]): void {
  load(s, s.index + 1, true);
  s.phase = 'driving';
  s.values.ready = false;
  hint(s, line ?? (s.run.pass.start.kmh ? 'drive.rolling' : 'drive.press_to_go'));
}

/** Back to the start of the level, and out to the map. */
export function leave(s: State): void {
  load(s, 0);
  s.options.onMap?.();
}
