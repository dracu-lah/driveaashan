/** A mistake: the car is stopped, the card comes up, and what is chosen on it. */
import type { Mistake } from '../../sim/types.ts';
import { DT } from '../../sim/world.ts';
import { rewindCard } from '../card.ts';
import { createReplay } from '../replay.ts';
import { copy } from '../snapshot.ts';
import { hint } from './hud.ts';
import { build, hold, leave } from './scenes.ts';
import type { State } from './state.ts';
import type { SessionEvent } from './types.ts';
import { demo, watch } from './watch.ts';

/** Seconds the car stands before its card comes up. */
const FREEZE = 0.4;

/** A mistake that rewinds is kept for its card; any other is noted and driven on from. */
export function mistook(s: State, made: Mistake): void {
  if (s.options.ride?.free) {
    if (made.result !== 'rewind') return hint(s, made.text);
    // The calm card: not counted, and nobody's card or joke with it.
    s.mistake = { ...made, free: true };
    return;
  }
  if (made.result === 'rewind') {
    s.mistake = made;
    return;
  }
  if (!s.noted.includes(made.text)) s.noted.push(made.text);
  // A mention is also said at once, as the car moves.
  if (made.result === 'mention' && made.rule !== 'noShortHorn') hint(s, made.text);
  // Seen in the glovebox; no card comes up while the car moves.
  s.deck?.mistake(made);
}

/** The car is stopped where it is for the mistake card. */
export function freeze(s: State): void {
  s.phase = 'freeze';
  s.timer = 0;
  // A free mistake, such as the wrong road, is no rewind.
  if (!s.mistake?.free) {
    s.rewinds++;
    s.why = s.mistake!.text;
  }
  s.values.glow = null;
  s.values.hint = null;
  s.cycle = [];
  s.options.sound?.stop();
}

/** One step of the frozen car, until the card is put up. */
export function stepFreeze(s: State): void {
  const { options, run } = s;
  const { recorder, screens, sound } = options;
  copy(s.before, run.world.player, run.world.actors);
  s.timer += DT;
  if (s.timer < FREEZE) return;
  s.phase = 'card';
  s.view = 'reveal';
  const mistake = s.mistake!;
  // A free one has the calm card alone: no friend's card and nothing extra offered.
  const { free } = mistake;
  const card = free ? undefined : s.deck?.mistake(mistake);
  const told = rewindCard(run.world, recorder, mistake, free ? 1 : s.rewinds);
  // A would-have-hit is not joked about.
  const aside = free || told.contact ? undefined : options.company?.say('slip');
  s.shownCard = { ...told, card, aside, watch: !free && !!demo(s), help: !free && !run.pass.parkIn };
  screens.showRewind(s.shownCard);
  s.deck?.keep();
  if (card) sound?.cue?.(card.color === 'red' && s.strength() === 'gentle' ? 'cardYellow' : `card${card.color === 'red' ? 'Red' : 'Yellow'}`);
}

/** Puts the picture at one recorded step. */
function show(s: State, at: number): void {
  const { recorder } = s.options;
  const { frame } = s;
  recorder.read(Math.max(0, at - 1), frame);
  copy(s.before, frame.player, frame.actors, frame.actorCount);
  recorder.read(at, frame);
  copy(s.after, frame.player, frame.actors, frame.actorCount);
}

/** One step under the card, which may be playing the drive again. */
export function stepCard(s: State): void {
  const { again, before, after } = s;
  if (!again) return copy(before, after.player, after.actors);
  const { at } = again;
  if (again.step()) s.options.screens.showReplay(again.view());
  if (at !== again.at) show(s, again.at);
  else copy(before, after.player, after.actors);
}

function showAgain(s: State): void {
  if (!s.again) return;
  show(s, s.again.at);
  s.options.screens.showReplay(s.again.view());
}

export function onCard(s: State, action: Extract<SessionEvent, { type: 'rewind' }>['action']): void {
  const { recorder, screens, still } = s.options;
  if (action === 'replay') {
    s.again = createReplay(s.run, recorder, s.mistake!, still?.() ?? false);
    showAgain(s);
  } else if (action === 'seat') {
    s.again?.toggleSeat();
    showAgain(s);
  } else if (action === 'next') {
    s.again?.next();
    showAgain(s);
  } else if (action === 'tap') {
    s.again?.tap();
  } else if (action === 'back') {
    s.again = null;
    show(s, recorder.length - 1);
    screens.showRewind({ ...s.shownCard, waited: true });
  } else if (action === 'retry') {
    s.run.restart();
    hold(s);
  } else if (action === 'watch') {
    watch(s);
  } else if (action === 'help') {
    s.assisted = true;
    build(s);
  } else if (action === 'later') {
    leave(s);
  }
}
