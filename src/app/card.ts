/** What the mistake card shows, read from the recording just before the mistake. */
import { createFrame, type Recorder } from '../sim/recorder.ts';
import type { CardView } from './cardDeck.ts';
import type { Aside } from './company.ts';
import type { Params } from './i18n.ts';
import { nextTime } from './nextTime.ts';
import type { Mistake, TextKey, World } from '../sim/types.ts';

export interface RewindCard {
  explain: TextKey;
  /** What to do next time, and the numbers in it. */
  next: TextKey;
  params: Params;
  /** A line from whoever rides along. */
  aside?: Aside;
  /** Which rewind of this scene, from 1. */
  count: number;
  contact: boolean;
  bars?: { seen: number; needed: number; passing: number };
  /** The bars' lengths on the road. */
  metres?: { seen: number; needed: number; passing: number };
  speedKmh?: number;
  /** The card for the mistake. */
  card?: CardView;
  /** A recorded careful drive of this scene is there to watch. */
  watch?: boolean;
  /** "Drive it with help" changes something here. */
  help?: boolean;
  /** Back from "See it again": nothing on the card waits. */
  waited?: boolean;
}

/** The share of the needed view from which a speed mistake is nearly right, and under which it is far off. */
const ALMOST = 0.85;
const FAR = 0.5;

/** Metres of clear view needed to drive at `speed`: `vSafeFor` the other way round. */
function viewNeeded(world: World, speed: number): number {
  const { delay, brake, share, gap } = world.level.defaults.vSafe;
  const grip = brake * (world.weather === 'rain' ? 0.8 : 1);
  const lag = (world.vehicle.air?.ramp ?? 0) / 2;
  return (speed * (delay + lag) + speed ** 2 / (2 * grip) + gap) / share;
}

export function rewindCard(world: World, recorder: Recorder, mistake: Mistake, count: number): RewindCard {
  const { rule, text, beganAt } = mistake;
  const frame = createFrame();
  // The state one step before the mistake began: contact has stopped the car by then.
  let i = recorder.length - 1;
  while (i > 0 && recorder.read(i, frame).time >= beganAt) i--;
  recorder.read(i, frame);
  const speed = Math.abs(frame.player.speed);
  const began = { sight: frame.sight, vSafe: frame.vSafe };
  // The advice names the tightest the road got, not the spot where the mistake began.
  let slowest = began.vSafe;
  while (rule === 'tooFast' && i > 0) {
    const { vSafe } = recorder.read(--i, frame);
    if (vSafe > 0) slowest = Math.min(slowest, vSafe);
  }
  const nothingCame = rule === 'tooFast' && world.actors.length === 0 && text === 'bend.too_fast';
  const card: RewindCard = {
    explain: nothingCame ? 'bend.nothing_came' : text,
    ...nextTime(world, mistake, slowest),
    count,
    contact: rule === 'contact',
  };
  if (rule === 'tooFast') {
    const seen = began.sight;
    const needed = viewNeeded(world, speed);
    const passing = viewNeeded(world, began.vSafe * 0.9);
    const longest = Math.max(seen, needed, passing);
    // Nearly right and far too fast are not told off in the same words.
    if (card.explain === 'bend.too_fast') {
      if (seen >= ALMOST * needed) card.explain = 'bend.almost';
      else if (seen < FAR * needed) card.explain = 'bend.far_too_fast';
    }
    card.speedKmh = speed * 3.6;
    card.bars = { seen: seen / longest, needed: needed / longest, passing: passing / longest };
    card.metres = { seen: Math.round(seen), needed: Math.round(needed), passing: Math.round(passing) };
  }
  return card;
}
