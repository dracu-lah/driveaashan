import { describe, expect, test } from 'vitest';
import { createI18n, LANGS } from '../../src/app/i18n.ts';
import { createStopRest, REST_SECONDS } from '../../src/app/stopRest.ts';
import { createStopScene, type ScoldingStrength, type StopCard } from '../../src/app/stopScene.ts';
import { createDoubleStop } from '../../src/sim/doublestop.ts';
import type { ActorType, DoubleStop, DoubleStopCause } from '../../src/sim/types.ts';

const DT = 1 / 60;
const report = (learner: DoubleStopCause[], other: DoubleStopCause[]): DoubleStop => ({
  ...createDoubleStop(),
  stage: 'braking',
  learner,
  other,
  fault: !learner.length ? 'other' : !other.length ? 'learner' : 'both',
});

/** Every sheet as a learner taps through, waiting long on each. */
function tapped(scene: ReturnType<typeof createStopScene>) {
  const seen: { card: StopCard; cue?: string }[] = [scene.start()];
  for (let sheet = 0; sheet < 9; sheet++) {
    for (let step = 0; step < 12 / DT; step++) {
      const sound = scene.tick(DT);
      if (sound) seen.push(sound);
    }
    const next = scene.next();
    if (next) seen.push(next);
  }
  return seen;
}
const played = (strength: ScoldingStrength) => tapped(createStopScene(report([], ['overCentreLine']), 'bus', strength));

describe('the Double Stop scene', () => {
  test('keeps the words up until the learner taps', () => {
    const scene = createStopScene(report([], ['overCentreLine']), 'bus', 'normal');
    const first = scene.start().card;
    for (let step = 0; step < 60 / DT; step++) {
      const sound = scene.tick(DT);
      if (sound) expect(sound.card).toEqual(first);
    }
    expect(scene.step).toBe('next');
  });

  test('has its sounds in order, and the sip only in full drama', () => {
    expect(played('normal').map((b) => b.cue)).toEqual(['shout', 'squeak', 'scold', 'sheep', 'soft', undefined]);
    expect(played('full').map((b) => b.cue)).toContain('sip');
    expect(played('normal').at(-1)!.card.step).toBe('ask');
  });

  test('gentle has no raised voice, window or telling off', () => {
    const seen = played('gentle');
    expect(seen.map((b) => b.cue)).toEqual(['thunk', 'card', undefined]);
    expect(seen.flatMap((b) => b.card.lines).filter((k) => /them|sorry|answer|shout|stop\.us\.over/.test(k))).toEqual([]);
  });

  test('a tap goes on, skip goes to the question, then the answer and the way on', () => {
    const scene = createStopScene(report(['tooFast'], []), 'car', 'normal');
    scene.start();
    scene.tick(0.9);
    expect(scene.next()).toBeNull();
    expect(scene.skip()).toBeNull();
    expect(scene.look()).toBeNull();
    scene.tick(0.2);
    expect(scene.next()?.card.step).toBe('next');
    // The same tap twice does not eat a sheet.
    expect(scene.next()).toBeNull();
    expect(scene.skip()?.card.step).toBe('ask');
    expect(scene.look()).toMatchObject({ step: 'retry', lines: ['stop.how.tooFast'] });
  });

  test('who is at fault picks the words', () => {
    const said = (stop: DoubleStop, other: ActorType = 'cycle') => {
      const scene = createStopScene(stop, other, 'normal');
      const cards = tapped(scene).map((b) => b.card);
      cards.push(scene.look()!);
      return cards;
    };
    const lines = (cards: StopCard[]) => cards.flatMap((c) => c.lines);
    const theirs = said(report([], ['reversed']));
    expect(lines(theirs)).toContain('stop.them.reversed');
    expect(lines(theirs)).toContain('stop.us.clear');
    expect(theirs.at(-1)!.step).toBe('drive');
    expect(theirs.map((c) => c.speaker)).toContain('stop.who.rider');
    expect(lines(said(report(['noLook'], [])))).toContain('stop.sorry');
    const both = lines(said(report(['didNotSlow'], ['overCentreLine'])));
    expect(both).toContain('stop.them.overCentreLine');
    expect(both).toContain('stop.us.didNotSlow');
    const woman = said(report([], ['reversed']), 'car');
    expect(lines(woman)).toContain('stop.them.reversed.chechi');
    expect(woman.map((c) => c.speaker)).toContain('stop.who.chechi');
  });

  test('every line it can say is written in both languages', () => {
    const mine: DoubleStopCause[] = ['overCentreLine', 'tooFast', 'noLook', 'followedTooClose', 'droveAtStanding', 'didNotSlow'];
    const stops = [...mine.map((c) => report([c], [])), report([], ['overCentreLine']), report([], ['reversed'])];
    const types: ActorType[] = ['bus', 'lorry', 'car', 'auto', 'scooter', 'cycle'];
    const i18n = createI18n('en');
    for (const stop of stops) {
      for (const type of types) {
        for (const strength of ['gentle', 'normal', 'full'] as const) {
          const scene = createStopScene(stop, type, strength);
          const cards = tapped(scene).map((b) => b.card);
          cards.push(scene.look()!);
          for (const card of cards) {
            for (const key of [card.speaker, ...card.lines]) {
              for (const lang of LANGS) {
                i18n.lang = lang;
                if (key) expect(i18n.line(key), `${lang} ${key}`).toBeDefined();
              }
            }
          }
        }
      }
    }
  });

  test('the instructor rests ten minutes of play', () => {
    const rest = createStopRest();
    expect(rest.resting).toBe(false);
    rest.used();
    rest.step(REST_SECONDS - 1);
    expect(rest.resting).toBe(true);
    rest.step(2);
    expect(rest.resting).toBe(false);
  });
});
