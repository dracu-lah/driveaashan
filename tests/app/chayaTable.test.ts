import { describe, expect, it } from 'vitest';
import { judge, type Meet } from '../../src/app/chayaTable.ts';

/** A car met a bus that stayed on its own side, then drifted to the middle further back. */
const meet: Meet = {
  you: { front: 3, rear: 0.6, width: 1.6 },
  other: { front: 7, rear: 2.5, width: 2.5 },
  road: { left: 3, right: 3 },
  t: -1.2,
  track: [
    { u: 20, t: 1.6 },
    { u: 8, t: 1.6 },
    { u: 0, t: 1.6 },
    { u: -8, t: 0.2 },
  ],
};

describe('where one could wait', () => {
  it('is good on your own side, out of its way', () => {
    expect(judge(meet, { u: -2, t: -2.2 })).toBe('good');
  });

  it('is not past the place where you met', () => {
    expect(judge(meet, { u: 3, t: -2.2 })).toBe('past');
  });

  it('is not over the centre line', () => {
    expect(judge(meet, { u: -2, t: -0.4 })).toBe('over');
  });

  it('leaves the other one the room it used', () => {
    expect(judge(meet, { u: -8, t: -1 })).toBe('inway');
  });

  it('knows that it carries on after the recording ends', () => {
    expect(judge(meet, { u: -16, t: -1 })).toBe('inway');
    expect(judge(meet, { u: -16, t: -2.2 })).toBe('good');
  });

  it('does not ask for a side where the road has none to give', () => {
    const narrow: Meet = { ...meet, road: { left: 1.2, right: 4 }, track: [{ u: 0, t: 2.6 }] };
    expect(judge(narrow, { u: -2, t: -0.4 })).toBe('good');
  });
});
