/** Sayippu drives, the test brakes: in time, too late, or not at all. */
import { describe, expect, test } from 'vitest';
import { pedals } from '../../src/app/autopilot.ts';
import { PAGES, ROUNDS, sayippuDrives, type Round } from '../../src/app/coachSayippu.ts';
import { createReveal } from '../../src/app/reveal.ts';
import { readTexts } from '../../tools/text/check.ts';
import { DT, type Sim } from '../../src/sim/world.ts';
import { sim } from './scene.ts';

/** `brake` is the learner's foot. Ends at a mistake that stops the drive, or past the bend. */
function drive({ level, pass, variant }: Round, brake: (run: Sim) => number) {
  const run = sim({ levelId: level, pass, variant });
  const reveal = createReveal();
  for (let i = 0; i < 150 / DT && run.world.phase === 'driving' && !reveal.bendIsOver(run); i++) {
    run.step(sayippuDrives(run, brake(run)));
    reveal.keep(run);
  }
  const mistake = run.world.mistakes.find((m) => m.result === 'rewind');
  return { mistake: mistake?.rule, accepted: !mistake && (run.world.phase === 'done' || reveal.bendIsOver(run)) };
}

const hold = (run: Sim): number => {
  const speed = Math.min(12 / 3.6, 0.9 * run.world.sight.vSafe);
  return run.world.player.speed > speed - 0.05 ? Math.max(0.05, pedals(run.world.player.speed, speed).brake ?? 0) : 0;
};

describe.each(ROUNDS)('$level $pass $variant', (round) => {
  test('braking early is accepted', () => {
    expect(drive(round, hold)).toEqual({ mistake: undefined, accepted: true });
  });

  test('no braking is stopped by the level rules', () => {
    expect(drive(round, () => 0).mistake).toBe('tooFast');
  });

  test('braking at the bend is too late', () => {
    expect(drive(round, (run) => (run.progress.lineU - run.progress.u < 2 ? 1 : 0)).mistake).toBeDefined();
  });
});

test('no page of the notebook says go', () => {
  const { texts } = readTexts();
  const keys = [...PAGES.flatMap((p) => [p.signal, p.sayippu, p.bittu, p.note]), 'coach.wait', 'coach.look', 'coach.slow', 'coach.choose'];
  for (const key of keys) {
    expect(texts.en[key]!.text).not.toMatch(/\bgo(es|ing)?\b/i);
    expect(texts.ml[key]!.text).not.toMatch(/പോകൂ|പൊക്കോ|വിട്ടോ/);
  }
});
