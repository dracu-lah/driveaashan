/** The level session after a mistake: the freeze, the card, the replay and the restart. */
import { describe, expect, test } from 'vitest';
import { createI18n, LANGS } from '../../src/app/i18n.ts';
import { createPath, pathU } from '../../src/sim/path.ts';
import type { PathHelp } from '../../src/sim/types.ts';
import { checkText, readTexts } from '../../tools/text/check.ts';
import { input } from '../drive/scene.ts';
import { warmup, level, roads, scenes, rig, stopAtBox, safely, fast, at } from './levelRig.ts';

describe('the playable bend', { timeout: 60_000 }, () => {
  test('too fast: freeze, card with own speed and bars, then the restart', () => {
    const { session, cards, until, drive } = at(1);
    drive(fast);
    until('freeze');
    until('card', 1);
    expect(session.view).toBe('reveal');
    expect(cards).toHaveLength(1);
    const [card] = cards;
    expect(['bend.too_fast', 'bend.almost', 'bend.far_too_fast']).toContain(card.explain);
    expect(card.speedKmh).toBeGreaterThan(20);
    expect(card.bars!.needed).toBeGreaterThan(card.bars!.seen);
    expect(card.bars!.passing).toBeLessThan(card.bars!.needed);

    session.on({ type: 'rewind', action: 'replay' });
    for (let i = 0; i < 60; i++) session.step();
    drive(() => input());
    session.on({ type: 'rewind', action: 'retry' });
    for (let i = 0; i < 60; i++) session.step();
    expect(session.phase).toBe('ready');
    expect(session.run.world.attempt).toBe(2);
    expect(session.run.world.player.speed).toBeCloseTo(25 / 3.6);
    drive(safely);
    until('done');
  });

  test('"See it again" names the foot\'s clue, and in the other seat marks the tap against first sight', () => {
    const { session, cards, replays, until, drive } = at(1);
    drive(fast);
    until('card');
    drive(() => input());
    const stepOn = (most: number) => {
      for (let i = 0; i < most && replays.at(-1)!.playing; i++) session.step();
    };

    session.on({ type: 'rewind', action: 'replay' });
    expect(replays.at(-1)).toMatchObject({ seated: false, playing: true, still: false, seatOffered: true });
    stepOn(20 * 60);
    expect(replays.some((v) => v.foot === 'lift')).toBe(true);
    expect(replays.at(-1)!.playing).toBe(false);

    session.on({ type: 'rewind', action: 'seat' });
    expect(replays.at(-1)!.seated).toBe(true);
    expect(replays.at(-1)!.foot).toBeUndefined();
    for (let i = 0; i < 30; i++) session.step();
    session.on({ type: 'rewind', action: 'tap' });
    stepOn(20 * 60);
    const end = replays.at(-1)!;
    expect(['rewind.first_sight', 'rewind.seen_all', 'rewind.never_seen']).toContain(end.line);
    if (end.marks) expect(end.marks.tap).toBeGreaterThan(0);

    session.on({ type: 'rewind', action: 'back' });
    expect(cards).toHaveLength(2);
    expect(cards[1]).toMatchObject({ explain: cards[0]!.explain, waited: true });
    expect(session.phase).toBe('card');
  });

  test('says nothing came when the road was empty', () => {
    const { cards, until, drive } = at(scenes.length - 1, (count) => count - 1);
    drive(fast);
    until('card');
    expect(cards[0].explain).toBe('bend.nothing_came');
  });

  test('every restart leaves at least 4 s before the decision', () => {
    for (const pass of level.passes) {
      const path = createPath(roads, pass.path);
      const metres = pathU(path, pass.bend!.piece, pass.bend!.line) - pathU(path, pass.restart.piece, pass.restart.s);
      expect(metres / (pass.restart.kmh / 3.6), pass.id).toBeGreaterThanOrEqual(4);
    }
  });

  test('path help is the player\'s setting', () => {
    let help: PathHelp = 'off';
    const game = rig(undefined, { pathHelp: () => help });
    expect(game.session.run.world.config.pathHelp).toBe('off');
    help = 'full';
    game.drive(stopAtBox);
    game.pass();
    expect(game.session.run.world.config.pathHelp).toBe('full');
  });

  test('pause stops the game until resumed', () => {
    const { session, paused, drive, until } = at(1);
    drive(safely);
    until('driving', 1);
    session.on({ type: 'pause' });
    const time = session.run.world.time;
    for (let i = 0; i < 60; i++) session.step();
    expect(session.run.world.time).toBe(time);
    expect(paused).toEqual(['level.1_4.title']);
    session.on({ type: 'resume' });
    session.step();
    expect(session.run.world.time).toBeGreaterThan(time);
  });

  test('every key it shows has text in both languages', () => {
    const { texts } = readTexts();
    const used = [
      ...level.passes.flatMap((p) => p.beats.flatMap((b) => b.do.flatMap((a) => ('hint' in a ? [a.hint] : [])))),
      ...warmup.passes[0].beats.flatMap((b) => b.do.flatMap((a) => ('hint' in a ? [a.hint] : []))),
      ...level.rules.map((r) => r.text),
      'drive.press_to_go', 'drive.touch_to_start', 'drive.nice_stop', 'bend.nothing_came', 'level.1_4.limit',
      'level.1_4.done', 'reveal.car', 'reveal.scooter', 'reveal.lorry', 'reveal.walker', 'reveal.nobody',
      'bend.almost', 'bend.far_too_fast', 'level.1_4.ask', 'results.no_rewind', 'rewind.watching', 'rewind.your_turn',
      ...level.stars.careful.map((h) => `habit.${h.type}`),
    ];
    expect(checkText(texts, { used })).toEqual([]);
    for (const lang of LANGS) for (const key of used) expect(createI18n(lang, texts).line(key), key).toBeDefined();
  });
});
