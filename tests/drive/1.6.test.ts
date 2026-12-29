/** The draw, the saved legs, the stars and the gaps of level 1.6. */
import { describe, expect, test } from 'vitest';
import { openSave } from '../../src/app/save.ts';
import { judgeStars, type PassResult } from '../../src/sim/stars.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import { pickVariant } from '../../src/sim/world.ts';
import { driveLeg, tripDriver } from './drivers/1.6.ts';
import { play } from './drivers.ts';
import { loadLevel, sim } from './scene.ts';
import { variantsOf } from './trip.ts';

const { level, roads } = loadLevel('1.6');
const [leg1, leg2, leg3] = level.passes;

/** Places of leg 1 where nothing happens: S1 without anybody behind, S2 without a walker. */
const empties = (variant: string): number => {
  const ids = leg1.variants.find((v) => v.id === variant)!.actors.map((a) => a.id);
  const humped = !!leg1.variants.find((v) => v.id === variant)!.humps;
  return Number(!ids.includes('behind')) + Number(!ids.includes('walker') && !humped);
};

describe('the draw', () => {
  test('has three legs', () => {
    expect(level.passes.map((p) => p.id)).toEqual(['leg1', 'leg2', 'leg3']);
  });

  // Legs 2 and 3 always have somebody, so leg 1 decides.
  test.each(leg1.variants.map((v) => v.id))('%s gives 4 or 5 active places of 6', (variant) => {
    expect([1, 2]).toContain(empties(variant));
  });

  test.each([leg2, leg3])('every variant of $id has a road user', (pass) => {
    for (const variant of pass.variants) expect(variant.actors.length).toBeGreaterThan(0);
  });

  test('a seed draws every variant sooner or later, the same one each time', () => {
    for (const pass of level.passes) {
      const drawn = Array.from({ length: 200 }, (_, seed) => pickVariant(pass, { rng: seed }));
      expect(new Set(drawn)).toEqual(new Set(pass.variants.map((v) => v.id)));
      expect(pickVariant(pass, { rng: 7 })).toBe(drawn[7]);
    }
  });
});

test('nothing on P16 starts or restarts in the quiet zone', () => {
  const quiet = roads['join-1.6-P16'].quiet!;
  expect(quiet).toEqual({ from: 110, to: 260 });
  const restarts = [...(leg1.restarts ?? []), ...level.rules.flatMap((r) => (r.restart ? [r.restart] : []))];
  const onP16 = restarts.filter((r) => r.piece === 'join-1.6-P16');
  expect(onP16.length).toBeGreaterThan(0);
  for (const pose of onP16) expect(pose.s).toBe(285);
});

test('leaving after a leg and coming back starts at the saved leg', () => {
  const stored = new Map<string, string>();
  const storage = () =>
    ({
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => void stored.set(k, v),
      removeItem: (k: string) => void stored.delete(k),
    }) as Storage;
  const first = openSave(storage);
  first.data.finishedScenes['1.6'] = ['leg1'];
  first.data.tripLeg = 1;
  expect(first.save()).toBe(true);

  const { data } = openSave(storage);
  const next = level.passes[data.tripLeg];
  expect(next.id).toBe(level.passes.find((p) => !data.finishedScenes['1.6'].includes(p.id))!.id);
  const run = sim({ levelId: '1.6', pass: next.id, variant: next.variants[0].id });
  driveLeg(run, tripDriver(), VEHICLES.small);
  expect(run.world.phase).toBe('done');
}, 60_000);

describe('stars', { timeout: 60_000 }, () => {
  const results: PassResult[] = level.passes.map((pass) => {
    const run = sim({ levelId: '1.6', pass: pass.id, variant: variantsOf(pass.id)[0] });
    driveLeg(run, tripDriver(), VEHICLES.small);
    const { rewinds, habits } = run.world;
    return { pass: pass.id, finished: run.world.phase === 'done', rewinds, assisted: false, habits };
  });
  const withRewinds = (count: number) => results.map((r, i) => (i ? r : { ...r, rewinds: count }));

  test('three for a careful trip, two with one rewind, one with two', () => {
    expect(judgeStars(level, results)).toBe(3);
    expect(judgeStars(level, withRewinds(1))).toBe(2);
    expect(judgeStars(level, withRewinds(2))).toBe(1);
  });

  test('a leg alone gives none', () => {
    expect(judgeStars(level, results.slice(0, 1))).toBe(0);
  });
});

test('driving through the yard does not end the trip: only parking does', () => {
  const run = sim({ levelId: '1.6', pass: 'leg3', variant: 'car' });
  // Well past the 185 m at which a pass without a bay would end.
  play(run, tripDriver(), 90);
  expect(run.world.player.piece).toBe('join-1.6-P11');
  expect(run.world.phase).not.toBe('done');
}, 60_000);

test('the hump is there only in the variants that draw it', () => {
  const humps = (variant: string) => sim({ levelId: '1.6', pass: 'leg1', variant }).world.roads['join-1.6-P03'].humps?.length ?? 0;
  for (const { id, humps: drawn } of leg1.variants) expect(humps(id), id).toBe(drawn?.length ?? 0);
  expect(leg1.variants.some((v) => v.humps)).toBe(true);
});

test('only the blockers of the leg being driven are built', () => {
  const ids = (pass: string) => sim({ levelId: '1.6', pass, variant: variantsOf(pass)[0] }).world.outlines.map((o) => o.id.split(':')[0]);
  expect(new Set(ids('leg1'))).toEqual(new Set(['van']));
  expect(ids('leg2')).toEqual([]);
  expect(new Set(ids('leg3'))).toEqual(new Set(['bank', 'yardWall']));
});

test('the street life wears a look, keeps out of the quiet zone and off the bay', () => {
  const quiet = roads['join-1.6-P16'].quiet!;
  for (const pass of level.passes) {
    for (const variant of pass.variants) {
      const street = variant.actors.filter((a) => a.id.startsWith('st-'));
      expect(street.length).toBeGreaterThan(3);
      for (const { look, parkedAt } of street) {
        expect(look).toBeDefined();
        const { piece, s } = parkedAt!;
        if (piece === 'join-1.6-P16') expect(s < quiet.from || s > 340).toBe(true);
        if (piece === 'join-1.6-P11') expect(s).toBeLessThan(pass.yard!.from);
      }
    }
  }
});
