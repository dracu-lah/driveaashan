import { describe, expect, it } from 'vitest';
import { createGovernor } from '../../src/render/quality.ts';

const AT_60 = 1000 / 60;

/** Feeds `count` frames of `ms`; returns how many of them changed a setting. */
function feed(governor: ReturnType<typeof createGovernor>, count: number, ms: number, ratio = 1.5): number {
  let changes = 0;
  for (let i = 0; i < count; i++) if (governor.push(ms, ratio)) changes++;
  return changes;
}

/** Past the first 2 s of a scene. */
function started(quality: 'low' | 'medium' | 'high' = 'high') {
  const governor = createGovernor(quality);
  feed(governor, 121, AT_60);
  return governor;
}

describe('quality governor', () => {
  it('does nothing for one spike', () => {
    const governor = started();
    expect(feed(governor, 20, AT_60)).toBe(0);
    expect(governor.push(400, 1.5)).toBe(false);
    expect(feed(governor, 200, AT_60)).toBe(0);
    expect(governor).toMatchObject({ quality: 'high', ratio: Infinity, every: 1 });
  });

  it('lowers the pixel ratio once for steady slowness that the step cures', () => {
    const governor = started();
    expect(feed(governor, 90, 25)).toBe(1);
    expect(governor.ratio).toBe(1.25);
    expect(feed(governor, 400, AT_60)).toBe(0);
    expect(governor.quality).toBe('high');
  });

  it('undoes a step that gains nothing and lowers the level instead', () => {
    const governor = started();
    feed(governor, 90, 25);
    expect(feed(governor, 30 + 90, 25, 1.25)).toBe(1);
    expect(governor).toMatchObject({ quality: 'medium', ratio: Infinity });
  });

  it('ends on the lowest level and pacing', () => {
    const governor = started();
    for (let i = 0; i < 20; i++) feed(governor, 200, 80, 1);
    expect(governor).toMatchObject({ quality: 'low', every: 2 });
  });

  it('does not judge a 120 Hz screen by 60 Hz numbers', () => {
    const governor = createGovernor('high');
    governor.setRefresh(1000 / 120);
    expect(governor.every).toBe(2);
    feed(governor, 121, AT_60);
    expect(feed(governor, 300, AT_60)).toBe(0);
    expect(feed(governor, 90, 25)).toBe(1);
  });

  it('goes up only between scenes, one step, and only after a scene without slowness', () => {
    const governor = started();
    feed(governor, 90, 25);
    feed(governor, 600, AT_60, 1.25);
    expect(governor.ratio).toBe(1.25);
    governor.newScene();
    // That scene had slow frames.
    expect(governor.ratio).toBe(1.25);
    feed(governor, 121 + 90, AT_60, 1.25);
    governor.newScene();
    expect(governor.ratio).toBe(Infinity);
    // It fails again, so the step stays closed.
    feed(governor, 121 + 90, 25);
    expect(governor.quality).toBe('medium');
  });

  it('keeps every frame of a 90 Hz screen only after a scene with cheap frames', () => {
    const governor = createGovernor('medium');
    governor.setRefresh(1000 / 90);
    expect(governor.every).toBe(2);
    governor.newScene(6);
    expect(governor.every).toBe(1);
    governor.newScene(14);
    expect(governor.every).toBe(2);
  });
});
