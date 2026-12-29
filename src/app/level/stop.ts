/** The Double Stop: the instructor brakes, and the scene takes the screen. */
import type { StopCue } from '../../audio/reactions.ts';
import type { DriveInput } from '../../sim/types.ts';
import { DT } from '../../sim/world.ts';
import { copy } from '../snapshot.ts';
import { createStopScene, type StopCard } from '../stopScene.ts';
import { hint, read } from './hud.ts';
import { hold } from './scenes.ts';
import type { State } from './state.ts';

/** The character's word comes with the explaining card, once the instructor is done. */
function withAside(s: State, card: StopCard): StopCard {
  if (card.step !== 'drive' && card.step !== 'retry') return card;
  return { ...card, aside: s.options.company?.say(card.step === 'drive' ? 'slow' : 'slip') };
}

function showBeat(s: State, beat: { card: StopCard; cue?: StopCue } | null): void {
  if (!beat) return;
  s.options.screens.showStop(beat.card);
  if (beat.cue) s.options.sound?.cue?.(beat.cue);
}

/** The instructor has braked: all other sound cuts and the scene takes the screen. */
export function beginStop(s: State): void {
  const { world } = s.run;
  const stop = world.doubleStop;
  const other = world.actors.find((a) => a.id === stop.actor)!.type;
  s.stoppedForBus = other === 'bus';
  s.stopScene = createStopScene(stop, other, s.strength(), s.deck?.doubleStop(stop));
  s.phase = 'stop';
  s.values.hint = null;
  s.values.glow = null;
  s.options.sound?.stop();
  showBeat(s, s.stopScene.start());
}

/** The two vehicles come to a stand under the scene, and then the world waits for it. */
export function playStop(s: State, controls: DriveInput): void {
  const { run, before, after } = s;
  const { world } = run;
  copy(before, after.player, after.actors);
  if (world.doubleStop.stage === 'braking') {
    run.step(controls);
    s.options.coach?.step();
    s.options.recorder.push(world, controls);
    copy(after, world.player, world.actors);
    if (s.run.world.phase === 'rewind') s.rewinds++;
  }
  read(s, null);
  showBeat(s, s.stopScene!.tick(DT));
}

function endStop(s: State): void {
  s.stopScene = null;
  s.deck?.keep();
  // We did well: on from standstill. Else the scene again, under the usual star rules.
  if (s.run.world.doubleStop.fault === 'other') {
    s.phase = 'driving';
    s.options.input.reset();
    s.options.screens.close();
    return;
  }
  s.run.restart();
  hold(s);
  if (!s.stoppedForBus || s.toldBuses) return;
  hint(s, 'stop.real_buses', Infinity);
  s.toldBuses = true;
}

/** A tap on the scene: go on, skip to the question, answer it, or end it. */
export function onStop(s: State, action: 'tap' | 'skip' | 'go'): void {
  const scene = s.stopScene;
  if (!scene) return;
  if (action === 'go') {
    if (scene.step === 'drive' || scene.step === 'retry') endStop(s);
  } else if (scene.step === 'ask') {
    // The frozen road from above, with what was hidden.
    s.view = 'reveal';
    s.options.screens.showStop(withAside(s, scene.look()!));
  } else {
    showBeat(s, action === 'skip' ? scene.skip() : scene.next());
  }
}
