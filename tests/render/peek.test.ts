import { describe, expect, it } from 'vitest';
import { createPeek, GLANCE_SECONDS, lookSide, swing } from '../../src/render/player/peek.ts';

describe('a look to a side', () => {
  it('a short look shows for about a second, the latest one', () => {
    const last = { leftShoulder: 2, rightShoulder: 3 };
    expect(lookSide(last, 3, 0)).toBe(1);
    expect(lookSide(last, 3 + GLANCE_SECONDS - 0.1, 0)).toBe(1);
    expect(lookSide(last, 3 + GLANCE_SECONDS, 0)).toBe(0);
    expect(lookSide({ leftShoulder: 3 }, 3.5, 0)).toBe(-1);
  });

  it('a held look stays, and a mirror look turns nothing', () => {
    expect(lookSide({ rightShoulder: 0 }, 60, 1)).toBe(1);
    expect(lookSide({}, 0, -1)).toBe(-1);
    expect(lookSide({ leftMirror: 1, rightMirror: 1 }, 1, 0)).toBe(0);
    expect(lookSide({ rightShoulder: 5 }, 1, 0)).toBe(0);
  });

  it('swings there and back, or cuts with reduced motion', () => {
    const peek = createPeek();
    expect(peek.update(1, 0.1, false)).toBeGreaterThan(0);
    expect(peek.update(1, 0.1, false)).toBeLessThan(1);
    expect(peek.update(1, 1, false)).toBe(1);
    expect(peek.update(0, 0.15, false)).toBeCloseTo(0.5);
    expect(peek.update(-1, 0, true)).toBe(-1);
  });

  it('turns less at speed', () => {
    for (const view of ['tilted', 'driver'] as const) {
      expect(swing(view, 1, 0)).toBeGreaterThan(1);
      expect(swing(view, 1, 12)).toBeLessThan(0.4);
      expect(swing(view, -1, -1)).toBe(-swing(view, 1, 0));
    }
  });
});
