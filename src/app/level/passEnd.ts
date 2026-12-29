/** A pass is over: what is said or shown of it, and the way on to the next. */
import { DT } from '../../sim/world.ts';
import type { TextKey } from '../../sim/types.ts';
import { copy } from '../snapshot.ts';
import { opening } from './guide.ts';
import { aside, hint, push } from './hud.ts';
import { results, summary } from './results.ts';
import { load, rollOn } from './scenes.ts';
import { isWarmup, type State } from './state.ts';
import type { Way } from './types.ts';

/** How long the reveal line stands before what else the pass has to say. */
const REVEAL_SECONDS = 3.5;

export const boarded = (s: State): boolean => s.run.world.level.passes.some((p) => p.next);
/** Another scene follows. Where boards choose the passes, one with no board is the last. */
const another = (s: State): boolean => (boarded(s) ? !!s.run.pass.next : s.index < s.options.scenes.length - 1);

export function finish(s: State, text: TextKey | null): void {
  const { options, values, run, reveal } = s;
  const { screens, sound, recorder } = options;
  s.phase = 'done';
  s.met = s.table?.captureMeet(run, recorder) ?? s.met;
  if (options.ride) {
    values.glow = null;
    values.offer = 'carryOn';
    sound?.stop();
    // A free drive goes on into the next stretch by itself.
    if (options.ride.free && !run.pass.next && another(s)) rollOn(s, null);
    return;
  }
  const { rewinds, assisted, habits, noted } = s;
  if (isWarmup(s)) s.options.onWarmup?.();
  if (!isWarmup(s)) s.runs.push({ pass: run.pass.id, finished: true, rewinds, assisted, habits, parked: run.world.parked, why: s.why });
  if (!isWarmup(s) && rewinds === 0 && !assisted) s.deck?.clean(options.scenes[s.index]!.level, run.pass, habits);
  s.deck?.keep();
  values.glow = null;
  // No sound picture or mirror stays on over what comes next.
  screens.hud.reset();
  sound?.stop();
  const heard = sound?.done?.(run.world, text === 'drive.bit_far' ? 'missedBox' : noted.length ? 'noted' : 'success');
  aside(s, options.company?.react(heard || undefined));
  // The car stands now, so the line stays until the drive moves on.
  s.asideUntil = Infinity;
  // Only a careful pass with something hidden is shown; otherwise the pass says what it has to.
  const line = options.coach || isWarmup(s) || noted.length ? null : reveal.line(run);
  const say = options.coach ? options.coach.lesson() : text;
  // A tap is asked only for a reveal, a note or the end.
  const next = options.scenes[s.index + 1];
  const nextPass = next?.level.passes.find((p) => p.id === next.pass);
  const told = nextPass && !nextPass.prompted && opening(nextPass.beats[0]);
  // A held pedal must not move a car that has to be looked round first.
  const looks = next?.level.rules.some((r) => r.type === 'noLook' && r.then === 'rewind' && r.passes?.includes(next.pass));
  if (!line && !noted.length && text !== 'drive.bit_far' && !run.pass.next && another(s) && !told && !looks) return rollOn(s, say);
  values.offer = 'carryOn';
  if (!line) {
    hint(s, say, Infinity);
    if (run.pass.next && !noted.length) chooseWay(s);
    return;
  }
  s.afterReveal = text;
  s.timer = 0;
  s.view = 'reveal';
  copy(s.before, reveal.moment.shot.player, reveal.moment.shot.actors);
  copy(s.after, reveal.moment.shot.player, reveal.moment.shot.actors);
  hint(s, line, Infinity);
}

/** The direction board: the signal the car stands with is offered first, no signal is straight on. */
export function chooseWay(s: State): void {
  const next = s.run.pass.next!;
  const ways = (['left', 'straight', 'right'] as const).flatMap((way): Way[] => (next[way] ? [{ way, pass: next[way] }] : []));
  const signalled = s.run.world.player.indicator;
  const chosen = ways.find((w) => w.way === signalled) ?? ways.find((w) => w.way === 'straight') ?? ways[0]!;
  s.options.board?.(s.run.world.level.id, ways, chosen.way, chosen.way === signalled, (pass) => {
    load(s, s.options.scenes.findIndex((scene) => scene.pass === pass));
    // Or "Carry on" stays up until the first touch.
    push(s);
  });
}

/** "Carry on" after a finished pass. */
export function carryOn(s: State): void {
  if (s.run.pass.next) chooseWay(s);
  else if (another(s)) load(s, s.index + 1);
  else if (s.options.coach) summary(s);
  else if (s.options.ride) load(s, s.options.ride.free ? 0 : s.index);
  else results(s);
}

/** One step of a finished pass or of the results: the car stands. */
export function stepDone(s: State): void {
  copy(s.before, s.after.player, s.after.actors);
  if (s.phase === 'done' && s.afterReveal && (s.timer += DT) >= REVEAL_SECONDS) {
    hint(s, s.afterReveal, Infinity);
    s.afterReveal = null;
  }
}
