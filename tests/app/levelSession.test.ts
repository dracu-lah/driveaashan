/** The level session: how a scene starts, what the HUD shows and how a lesson is offered. */
import { describe, expect, test } from 'vitest';
import { input } from '../drive/scene.ts';
import { scenes, rig, stopAtBox, safely, fast, at } from './levelRig.ts';

describe('the playable bend', { timeout: 60_000 }, () => {
  test('is the box, then each pass with its variants', () => {
    expect(scenes.map((s) => `${s.pass}:${s.variants.length}`)).toEqual(['warm:1', 'A:1', 'B:5', 'C:5']);
  });

  test('holds still until the first touch', () => {
    const { session } = at(0);
    for (let i = 0; i < 120; i++) session.step();
    expect(session.phase).toBe('ready');
    expect(session.run.world.stepCount).toBe(0);
    expect(session.hud.hint?.key).toBe('drive.press_to_go');
  });

  test('the driving controls are away only while a finished pass is shown from above', () => {
    const { session, drive, until } = at(1);
    drive(safely);
    until('done');
    expect(session.hud.away).toBe(session.view === 'reveal' || session.view === 'top');
  });

  test('a later part does not ask again for a touch', () => {
    const { session } = at(1);
    expect(session.hud.hint?.key).not.toBe('drive.touch_to_start');
  });

  test('a stop at the box ends the first drive, and the car rolls on with no tap', () => {
    const { hints, pass, drive, session } = at(0);
    drive(stopAtBox);
    pass();
    expect(hints).toContain('drive.now_brake');
    expect(session.sceneIndex).toBe(1);
    expect(session.phase).toBe('driving');
    expect(session.hud.hint?.key).toBe('drive.nice_stop');
    expect(session.hud.offer).toBeNull();
    const before = session.run.world.stepCount;
    drive(() => input());
    session.step();
    expect(session.run.world.stepCount).toBeGreaterThan(before);
  });

  test('the first drive levels off at 20 km/h', () => {
    const { drive, session } = at(0);
    drive(() => input({ throttle: 1 }));
    let fastest = 0;
    for (let i = 0; i < 8 * 60; i++) {
      session.step();
      fastest = Math.max(fastest, session.hud.kmh);
    }
    expect(fastest).toBeGreaterThan(19);
    expect(fastest).toBeLessThan(21);
  });

  test.each([0, 1, 2, 3, 4])('a careful driver finishes the level safely, variant %i', (variant) => {
    const game = rig((count) => Math.min(variant, count - 1));
    for (let i = 0; i < scenes.length; i++) {
      game.drive(i === 0 ? stopAtBox : safely);
      // The strip belongs to the guided passes only.
      if (scenes[i]!.pass === 'C') expect(game.session.run.world.cue).toBe('off');
      game.pass();
    }
    expect(game.cards).toEqual([]);
    expect(game.session.phase).toBe('results');
    // The limit is on the results card only; the drive's last line names something done well.
    expect(game.hints).not.toContain('level.1_4.limit');
    // Stopping for a road user costs nothing. The test driver does not move left past the walker.
    expect(game.results[0]!.stars!.careful.note).toBe(variant === 2 ? 'habit.keptLeft' : 'results.no_rewind');
    expect(game.stars).toEqual([variant === 2 ? 2 : 3]);
    // Nothing comes after 1.4 yet, so "Next" leaves for the start screen.
    game.session.on({ type: 'results', action: 'next' });
    expect(game.maps()).toBe(1);
    expect(game.session.sceneIndex).toBe(0);
    expect(game.session.phase).toBe('ready');
  });

  test.each([
    [1, 'reveal.car'],
    [2, 'reveal.scooter'],
    [4, 'reveal.lorry'],
    [0, 'reveal.nobody'],
  ] as const)('a careful pass also shows what was round the bend, variant %i: %s', (variant, line) => {
    const empty = line === 'reveal.nobody';
    const game = at(2, (count) => (empty ? 0 : Math.min(variant, count - 1)));
    game.drive(safely);
    // The reversing lorry stays ahead, so that pass runs to the end of the road.
    if (line !== 'reveal.lorry') game.until('ending');
    game.until('done');
    if (line !== 'reveal.lorry') expect(Math.abs(game.session.run.world.player.speed)).toBeLessThan(0.5);
    expect(game.session.view).toBe('reveal');
    expect(game.session.hud.hint?.key).toBe(line);
    expect(game.session.hud.away).toBe(true);
    expect(game.session.hud.signals).toBe(false);
    expect(game.session.hud.offer).toBe('carryOn');
  });

  test('a waiting car is ready, with only the controls it needs', () => {
    const { session, until, drive } = at(0);
    session.step();
    session.on({ type: 'restart' });
    expect(session.hud.ready).toBe(true);
    expect(session.hud.controls).toEqual(['steer', 'brake', 'accelerator', 'pause']);
    drive(stopAtBox);
    until('driving', 1);
    expect(session.hud.ready).toBe(false);
  });

  test('the horn and the road mirror arrive when the lesson points at them', () => {
    const { session, until, drive } = at(1);
    session.on({ type: 'restart' });
    expect(session.hud.controls).not.toContain('horn');
    drive(safely);
    until('done');
    session.on({ type: 'offer', offer: 'carryOn' });
    expect(session.hud.controls).toContain('horn');
    expect(session.hud.controls).toContain('roadMirror');
  });

  /** Drives into the card `times` times, trying again after each but the last. */
  function fail(game: ReturnType<typeof rig>, times: number): void {
    for (let i = 0; i < times; i++) {
      game.drive(fast);
      game.until('card');
      if (i < times - 1) game.session.on({ type: 'rewind', action: 'retry' });
    }
  }

  test('"Watch me once" shows a careful pass, then hands the scene back', async () => {
    const game = at(1);
    await game.session.demosLoaded;
    fail(game, 3);
    expect(game.cards.map((c) => c.count)).toEqual([1, 2, 3]);
    expect(game.cards.every((c) => c.watch)).toBe(true);
    game.drive(() => input());
    game.session.on({ type: 'rewind', action: 'watch' });
    expect(game.session.phase).toBe('watching');
    game.until('ready');
    expect(game.cards).toHaveLength(3);
    expect(game.session.hud.hint?.key).toBe('rewind.your_turn');
    expect(game.session.run.world.time).toBe(0);
  });

  test('"Drive it with help" limits the speed and earns one star', () => {
    const game = at(3);
    fail(game, 4);
    game.drive(() => input());
    game.session.on({ type: 'rewind', action: 'help' });
    expect(game.session.run.world.config.assisted).toBe(true);
    game.drive(safely);
    game.pass();
    expect(game.stars).toEqual([1]);
    expect(game.results[0]!.help).toEqual(['path', 'limiter']);
  });

  test('"Come back later" leaves for the start screen', () => {
    const game = at(1);
    fail(game, 1);
    game.session.on({ type: 'rewind', action: 'later' });
    expect(game.maps()).toBe(1);
    expect(game.session.sceneIndex).toBe(0);
    expect(game.session.phase).toBe('ready');
  });
});
