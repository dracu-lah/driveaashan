import { describe, expect, test } from 'vitest';
import numbers from '../../content/friends/numbers.json' with { type: 'json' };
import { nextRandom } from '../../src/sim/rng.ts';
import { BitWriter, fromBase64url, toBase64url } from '../../src/friends/bits.ts';
import {
  cutLink, MAX_LINK, MAX_POINTS, readLink, runLink, seal, writeLink,
  type Link, type RunLink,
} from '../../src/friends/link.ts';

const way = (n: number): RunLink['points'] => Array.from({ length: n }, (_, i) => ({ x: 0, z: 0 - 12 * i, h: 0 }));

const run = (part: Partial<RunLink> = {}): RunLink => ({
  kind: 'run', card: 'angledBay', seed: 0xfedcba98, vehicle: 'larger', gearbox: 'manual', fingerprint: 0x89abcdef,
  nickname: 255, touches: [{ point: 3, object: 'wall' }], looked: [true, false], points: way(20), ...part,
});

const invite: Link = { kind: 'invite', nickname: 7, bays: [{ card: 'angledBay', seed: 1 }, { card: 'slope', seed: 2 ** 32 - 1 }] };
const quiz: Link = { kind: 'quiz', nickname: 0, answers: Array.from({ length: 10 }, (_, i) => ({ question: 21 + i, rev: 1, choice: i % 8 })) };

const reason = (fragment: string): string => {
  const read = readLink(fragment);
  return read.ok ? 'ok' : read.reason;
};

/** Every value of a link that was accepted is inside its limit. */
function inside(link: Link): void {
  expect(writeLink(link)).not.toBeNull();
}

describe('a link', () => {
  test.each([['run', run()], ['invitation', invite], ['questions', quiz]])('of a %s reads back as written', (_, link) => {
    const fragment = writeLink(link)!;
    expect(fragment).toMatch(/^#f1\.[piq][A-Za-z0-9_-]+$/);
    expect(readLink(fragment)).toEqual({ ok: true, link });
  });

  test('is cut out of a pasted message', () => {
    const fragment = writeLink(invite)!;
    expect(cutLink(`Same bay for you: https://example.invalid/play/${fragment} see you`)).toBe(fragment);
    expect(cutLink('nothing here')).toBeNull();
  });

  test.each<[string, Partial<RunLink>]>([
    ['one point', { points: way(1) }],
    ['too many points', { points: way(MAX_POINTS + 1) }],
    ['a start far from the start', { points: way(3).map((p) => ({ ...p, x: p.x + 26 })) }],
    ['a step over 30 cm', { points: [{ x: 0, z: 0, h: 0 }, { x: 0, z: -16, h: 0 }] }],
    ['a turn sharper than anything', { points: [{ x: 0, z: 0, h: 0 }, { x: 0, z: -12, h: 33 }] }],
    ['16 touches', { touches: Array(16).fill({ point: 0, object: 'wall' }) }],
    ['a touch after the end', { touches: [{ point: 20, object: 'wall' }] }],
    ['32 beginnings of reversing', { looked: Array(32).fill(true) }],
    ['a nickname out of the list', { nickname: numbers.nicknames }],
    ['an unknown card', { card: 'constructor' }],
    ['an unknown vehicle', { vehicle: 'rocket' }],
    ['an unknown object', { touches: [{ point: 0, object: 'toString' }] }],
    ['a seed over 32 bits', { seed: 2 ** 32 }],
  ])('with %s is not written', (_, part) => {
    expect(writeLink(run(part))).toBeNull();
  });

  test('keeps bays and questions within their counts', () => {
    expect(writeLink({ kind: 'invite', nickname: 0, bays: [] })).toBeNull();
    expect(writeLink({ kind: 'invite', nickname: 0, bays: Array(4).fill({ card: 'ferry', seed: 0 }) })).toBeNull();
    expect(writeLink({ kind: 'quiz', nickname: 0, answers: Array(11).fill({ question: 1, rev: 0, choice: 0 }) })).toBeNull();
    expect(writeLink({ kind: 'quiz', nickname: 0, answers: [{ question: 70, rev: 0, choice: 0 }] })).toBeNull();
  });

  /** A run up to its path, then `count` points that all repeat one change. */
  function body(count: number, first = 0, change = 0, spare = 0): Uint8Array {
    const bits = new BitWriter();
    for (const [value, width] of [[1, 8], [0, 32], [1, 5], [0, 1], [0, 32], [0, 8], [0, 4], [0, 5], [count, 10], [first, 9], [0, 9], [0, 9]]) {
      bits.write(value, width);
    }
    for (let i = 0; i < 3; i++) bits.write(0, 3);
    for (let column = 0; column < 3; column++) {
      for (let i = 1; i < count; i++) bits.rice(column === 0 && i === 1 ? change : 0, 0);
    }
    bits.write(spare, spare ? 8 : 0);
    return bits.done();
  }

  test('is checked again by the reader', () => {
    expect(reason(seal('p', body(2)))).toBe('ok');
    expect(reason(seal('p', body(1)))).toBe('incomplete');
    expect(reason(seal('p', body(MAX_POINTS + 1)))).toBe('incomplete');
    expect(reason(seal('p', body(2, 52)))).toBe('incomplete');
    expect(reason(seal('p', body(2, 0, 32)))).toBe('incomplete');
    expect(reason(seal('p', body(3, 0, 127)))).toBe('incomplete');
    expect(reason(seal('p', body(2, 0, 200)))).toBe('incomplete');
    expect(reason(seal('p', body(2, 0, 0, 1)))).toBe('incomplete');
    expect(reason(seal('p', Uint8Array.of(...body(2), 0)))).toBe('incomplete');
  });

  test('says when it is from another version', () => {
    const fragment = writeLink(invite)!;
    expect(reason(fragment.replace('#f1.', '#f2.'))).toBe('newer');
    expect(reason(fragment.replace('#f1.', '#f0.'))).toBe('old');
    expect(reason(seal('z', Uint8Array.of(0)))).toBe('newer');
    const bits = new BitWriter();
    bits.write(0, 8);
    bits.write(1, 2);
    bits.write(200, 8);
    bits.write(0, 32);
    expect(reason(seal('i', bits.done()))).toBe('newer');
  });

  test('longer than the limit is not read, and a long way goes as an invitation', () => {
    expect(reason(`#f1.p${'A'.repeat(MAX_LINK)}`)).toBe('incomplete');
    const zigzag = Array.from({ length: MAX_POINTS }, (_, i) => ({ x: (i % 2) * 8, z: 0 - 12 * i, h: (i % 2) * 20 }));
    const sent = runLink(run({ points: zigzag, touches: [] }));
    expect(sent.invitation).toBe(true);
    expect(readLink(sent.fragment!)).toMatchObject({ ok: true, link: { kind: 'invite', bays: [{ card: 'angledBay' }] } });
    expect(runLink(run()).invitation).toBe(false);
  });

  test('base64url is read only in the form it is written', () => {
    for (const bad of ['A', 'AB', 'A=', 'A A']) expect(fromBase64url(bad)).toBeNull();
    expect(fromBase64url(toBase64url(Uint8Array.of(1, 2, 250, 255)))).toEqual(Uint8Array.of(1, 2, 250, 255));
  });

  test('of 100,000 random, cut and changed ones never throws and never breaks a limit', () => {
    const rng = { rng: 12 };
    const below = (n: number): number => Math.floor(nextRandom(rng) * n);
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_#.=% \u0000é';
    const text = (n: number): string => Array.from({ length: n }, () => chars[below(chars.length)]).join('');
    const real = [run(), run({ points: way(300) }), invite, quiz].map((link) => writeLink(link)!);
    const bodies = real.map((fragment) => ({ kind: fragment[4], bytes: fromBase64url(fragment.slice(5))!.slice(0, -2) }));
    let accepted = 0;
    for (let i = 0; i < 100_000; i++) {
      const source = real[below(real.length)];
      let fragment: string;
      if (i % 5 === 0) {
        fragment = (i % 10 ? '#f1.p' : '') + text(below(200));
      } else if (i % 5 === 1) {
        fragment = source.slice(0, below(source.length));
      } else if (i % 5 === 2) {
        const at = below(source.length);
        fragment = source.slice(0, at) + text(1 + below(3)) + source.slice(at + 1);
      } else {
        // With a right check sum, so that the reader behind it is reached.
        const { kind, bytes } = bodies[below(bodies.length)];
        const changed = i % 5 === 3 ? bytes.slice() : Uint8Array.from({ length: below(120) }, () => below(256));
        for (let n = 1 + below(4); n > 0 && changed.length; n--) changed[below(changed.length)] ^= 1 << below(8);
        fragment = seal(kind, changed.slice(0, below(3) ? changed.length : below(changed.length + 1)));
      }
      const read = readLink(fragment);
      if (read.ok) {
        accepted++;
        inside(read.link);
      }
      cutLink(fragment);
    }
    expect(accepted).toBeGreaterThan(100);
  });
});
