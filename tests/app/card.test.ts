import { expect, test } from 'vitest';
import { rewindCard } from '../../src/app/card.ts';
import type { Recorder } from '../../src/sim/recorder.ts';
import type { Mistake, World } from '../../src/sim/types.ts';

const params = { delay: 1.5, brake: 3.5, share: 0.5, gap: 2 };
const speed = 30 / 3.6;
const needed = (speed * params.delay + speed ** 2 / (2 * params.brake) + params.gap) / params.share;

function explain(seen: number): string {
  const world = { level: { defaults: { vSafe: params } }, weather: 'dry', vehicle: {}, actors: [{}] } as unknown as World;
  const recorder = {
    length: 1,
    read: (_: number, frame: { time: number; sight: number; vSafe: number; player: { speed: number } }) => {
      Object.assign(frame, { time: 0, sight: seen, vSafe: 4 });
      frame.player.speed = speed;
      return frame;
    },
  } as unknown as Recorder;
  const mistake = { rule: 'tooFast', text: 'bend.too_fast', beganAt: 1, result: 'rewind' } as Mistake;
  return rewindCard(world, recorder, mistake, 1).explain;
}

test('the three speed messages change just over and not just under their limits', () => {
  expect(explain(needed * 0.86)).toBe('bend.almost');
  expect(explain(needed * 0.84)).toBe('bend.too_fast');
  expect(explain(needed * 0.51)).toBe('bend.too_fast');
  expect(explain(needed * 0.49)).toBe('bend.far_too_fast');
});
