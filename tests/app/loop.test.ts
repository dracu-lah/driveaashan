import { describe, expect, test, vi } from 'vitest';
import { createLoop, SLOWER, type LoopOptions } from '../../src/app/loop.ts';

function rig(part: Partial<LoopOptions> = {}) {
  let next: (now: number) => void = () => {};
  const listeners: (() => void)[] = [];
  const page = {
    visibilityState: 'visible',
    addEventListener: (_: string, listener: () => void) => listeners.push(listener),
    removeEventListener: () => {},
  };
  const step = vi.fn();
  const alphas: number[] = [];
  const loop = createLoop({
    step,
    draw: (alpha) => alphas.push(alpha),
    page: page as unknown as Document,
    requestFrame: (callback) => ((next = callback), 1),
    cancelFrame: () => {},
    ...part,
  });
  loop.start();
  let now = 0;
  const run = (hz: number, seconds: number) => {
    for (let i = 0; i < seconds * hz; i++) next((now += 1000 / hz));
  };
  const hide = (state: string) => {
    page.visibilityState = state;
    listeners.forEach((listener) => listener());
  };
  return { loop, step, alphas, run, hide };
}

describe('the frame loop', () => {
  test.each([30, 60, 90, 120])('takes 60 steps a second on a %i Hz screen', (hz) => {
    const { step, alphas, run } = rig();
    run(hz, 2);
    expect(Math.abs(step.mock.calls.length - 120)).toBeLessThanOrEqual(2);
    expect(alphas.every((alpha) => alpha >= 0 && alpha <= 1)).toBe(true);
  });

  test('a slower pace takes that share of the steps, at any time it is set', () => {
    let pace = 1;
    const { step, run } = rig({ pace: () => pace });
    run(60, 1);
    pace = SLOWER;
    run(60, 2);
    expect(Math.abs(step.mock.calls.length - (60 + 120 * SLOWER))).toBeLessThanOrEqual(2);
    expect(SLOWER).toBeLessThan(1);
  });

  test('skips refused refreshes and keeps the pace', () => {
    let tick = 0;
    const { step, alphas, run } = rig({ accept: () => ++tick % 2 === 0 });
    run(60, 2);
    expect(alphas.length).toBe(60);
    expect(Math.abs(step.mock.calls.length - 120)).toBeLessThanOrEqual(3);
  });

  test('a long gap is dropped, not caught up', () => {
    const { step, run } = rig();
    run(60, 1);
    step.mockClear();
    run(1, 1);
    expect(step.mock.calls.length).toBeLessThanOrEqual(6);
  });

  test('pauses when the page is hidden and waits to be resumed', () => {
    const onHidden = vi.fn();
    const { loop, step, run, hide } = rig({ onHidden });
    run(60, 1);
    hide('hidden');
    hide('visible');
    step.mockClear();
    run(60, 1);
    expect(onHidden).toHaveBeenCalledTimes(1);
    expect(step).not.toHaveBeenCalled();
    loop.resume();
    run(60, 1);
    expect(step.mock.calls.length).toBeGreaterThan(55);
  });
});
