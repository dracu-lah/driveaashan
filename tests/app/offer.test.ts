import { describe, expect, test } from 'vitest';
import { offers } from '../../src/ui/rewind/offer.ts';

const all = { contact: true, watch: true, help: true };

describe('what the mistake card offers', () => {
  test('nothing after the first miss', () => {
    expect(offers({ ...all, count: 1 })).toEqual({ offer: undefined, rest: [] });
  });

  test('one offer at a time, the others behind "More"', () => {
    expect(offers({ ...all, count: 2 })).toEqual({ offer: 'watch', rest: ['bigger'] });
    expect(offers({ ...all, count: 3 })).toEqual({ offer: 'watch', rest: ['bigger'] });
    expect(offers({ ...all, count: 4 })).toEqual({ offer: 'help', rest: ['bigger', 'watch', 'later'] });
    expect(offers({ ...all, count: 7 })).toEqual({ offer: 'later', rest: ['bigger', 'watch', 'help'] });
  });

  test('what would change nothing is not offered', () => {
    expect(offers({ count: 2 })).toEqual({ offer: undefined, rest: [] });
    expect(offers({ count: 2, watch: true })).toEqual({ offer: 'watch', rest: [] });
    expect(offers({ ...all, count: 3, watch: false, larger: true })).toEqual({ offer: undefined, rest: [] });
    expect(offers({ count: 4 })).toEqual({ offer: undefined, rest: ['later'] });
  });
});
