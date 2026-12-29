import { describe, expect, test } from 'vitest';
import numbers from '../../content/friends/numbers.json' with { type: 'json' };
import { cardFingerprint } from '../../src/friends/fingerprint.ts';
import { readLink, writeLink, type RunLink } from '../../src/friends/link.ts';
import { checkPath, createRecorder, worldPose, type CardGround, type CarPose } from '../../src/friends/path.ts';
import { blockerOutlines } from '../../src/sim/road/surface.ts';
import type { Level, SimEvent, VehicleId } from '../../src/sim/types.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import { start } from '../drive/drivers/1.5.ts';
import { loadLevel } from '../drive/scene.ts';

const { level, roads } = loadLevel('1.5');
const HOME: CarPose = { x: 0, z: 0, heading: 0 };
const open: CardGround = { start: HOME, area: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 }, objects: [] };

const link = (way: ReturnType<ReturnType<typeof createRecorder>['way']>, part: Partial<RunLink> = {}): RunLink => ({
  kind: 'run', card: 'angledBay', seed: 1, vehicle: 'small', gearbox: 'auto', fingerprint: 0, nickname: 0,
  points: way.points, touches: way.touches, looked: way.looked, ...part,
});

/** Straight on, round a bend, then back again, `step` metres of way at a time. */
function handMade(step: number) {
  const recorder = createRecorder(HOME);
  const pose = { x: 0, z: 0, heading: 0 };
  const go = (length: number, curvature: number, sign: number) => {
    const n = Math.round(length / step);
    for (let i = 0; i < n; i++) {
      pose.heading += (sign * curvature * step) / 2;
      pose.x += sign * step * Math.sin(pose.heading);
      pose.z -= sign * step * Math.cos(pose.heading);
      pose.heading += (sign * curvature * step) / 2;
      recorder.add(pose);
    }
  };
  go(3, 0, 1);
  go(2, 0.2, 1);
  recorder.reversed(true);
  go(1.6, 0.2, -1);
  return recorder.way();
}

describe('the path', () => {
  test('keeps points by way, not by time', () => {
    const slow = handMade(0.002);
    const fast = handMade(0.1);
    expect(writeLink(link(fast))).toBe(writeLink(link(slow)));
    // The start, 20 along, the turn, and 6 back with the end.
    expect(slow.points).toHaveLength(1 + 20 + 7);
    expect(checkPath(slow, open, VEHICLES.small)).toBeNull();
  });

  test('adds nothing while the car stands or barely rolls back', () => {
    const recorder = createRecorder(HOME);
    for (let i = 1; i <= 100; i++) recorder.add({ ...HOME, z: -0.01 * i });
    for (let i = 0; i < 100; i++) recorder.add({ ...HOME, z: -1 + ((i + 1) % 2) * 0.01 });
    expect(recorder.way().points).toHaveLength(5);
  });

  test('says when it outgrew a link', () => {
    const recorder = createRecorder(HOME);
    for (let i = 1; i <= 900; i++) recorder.add({ ...HOME, z: -0.25 * i });
    expect(recorder.way()).toMatchObject({ whole: false, points: { length: 800 } });
  });

  test('is measured from the start pose', () => {
    const from = { x: 120, z: -40, heading: 2 };
    const recorder = createRecorder(from);
    const to = { x: from.x + Math.sin(2), z: from.z - Math.cos(2), heading: 2 };
    recorder.add(to);
    const end = recorder.way().points.at(-1)!;
    expect(end).toEqual({ x: 0, z: -50, h: 0 });
    expect(Math.hypot(worldPose(end, from).x - to.x, worldPose(end, from).z - to.z)).toBeLessThan(0.02);
  });

  test('that leaves the area, turns too sharply or goes through a wall cannot be shown', () => {
    const way = handMade(0.1);
    expect(checkPath(way, { ...open, area: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 } }, VEHICLES.small)).toBe('area');
    const sharp = { touches: [], points: [{ x: 0, z: 0, h: 0 }, { x: 0, z: -12, h: 12 }] };
    expect(checkPath(sharp, open, VEHICLES.small)).toBe('turn');
    const post = { object: 'post', points: [{ x: -0.1, z: -5 }, { x: 0.1, z: -5 }, { x: 0.1, z: -5.2 }, { x: -0.1, z: -5.2 }] };
    const ground = { ...open, objects: [post] };
    expect(checkPath(way, ground, VEHICLES.small)).toBe('touch');
    const named = way.points.map((_, point) => ({ point, object: 'post' }));
    expect(checkPath({ ...way, touches: named }, ground, VEHICLES.small)).toBeNull();
  });
});

describe('a drive of level 1.5', () => {
  test.each<[VehicleId, string]>([['small', 'A'], ['small', 'B'], ['larger', 'A'], ['larger', 'B']])(
    'in the %s car, pass %s, comes through a link unchanged',
    (vehicle, passId) => {
      const { run, driver } = start(passId, level.passes.find((p) => p.id === passId)!.variants[0].id, vehicle);
      const { player } = run.world;
      const from = { x: player.x, z: player.z, heading: player.heading };
      const recorder = createRecorder(from);
      const events: SimEvent[] = [];
      const step = driver.proxy.step;
      const marks: string[] = [];
      driver.proxy.step = (part) => {
        step(part);
        recorder.add(player);
        // The driver's waits step past this, so take the first step at or after each mark.
        while (run.world.time >= [30, 90][marks.length]) {
          const seconds = [30, 90][marks.length];
          marks.push(`${writeLink(link(recorder.way(), { vehicle }))!.length - 1} characters at ${seconds} s`);
        }
        events.push(...run.world.events.filter((e) => e.type === 'contact'));
      };
      driver.until(() => {
        const into = driver.park();
        driver.leave(into);
        driver.exit();
      });
      expect(run.world.phase).toBe('done');
      expect(events).toEqual([]);
      const way = recorder.way();
      expect(way.whole).toBe(true);
      const sent = link(way, { vehicle, fingerprint: cardFingerprint(level, passId, roads, VEHICLES[vehicle]) });
      const fragment = writeLink(sent)!;
      const metres = (way.points.length - 1) / 4;
      marks.push(`${fragment.length - 1} at the end (${run.world.time.toFixed(0)} s, about ${metres.toFixed(0)} m)`);
      console.log(`${vehicle} ${passId}: ${marks.join(', ')}`);
      expect(fragment.length - 1).toBeLessThanOrEqual(1200);
      expect(readLink(fragment)).toEqual({ ok: true, link: sent });
      const ground: CardGround = {
        start: from,
        area: { minX: from.x - 200, maxX: from.x + 200, minZ: from.z - 200, maxZ: from.z + 200 },
        objects: level.blockers.flatMap((b) => blockerOutlines(roads[b.piece], b).map((o) => ({ object: b.type, points: o.points }))),
      };
      expect(checkPath(way, ground, VEHICLES[vehicle])).toBeNull();
    },
  );
});

describe('the fingerprint', () => {
  const print = (change: (copy: Level) => void = () => {}, vehicle: VehicleId = 'small'): number => {
    const copy = structuredClone(level);
    copy.props.push({ id: 'post', type: 'post' as Level['props'][number]['type'], piece: 'P11', s: 130, side: 'left' });
    change(copy);
    return cardFingerprint(copy, 'A', roads, VEHICLES[vehicle]);
  };

  test('changes with a moved post, start, bay or vehicle', () => {
    const before = print();
    expect(print((l) => (l.props.at(-1)!.s += 0.5))).not.toBe(before);
    expect(print((l) => (l.passes[0].start.s += 1))).not.toBe(before);
    expect(print((l) => l.rules.forEach((r) => r.type === 'notInBay' && (r.bay!.width += 0.1)))).not.toBe(before);
    expect(print(() => {}, 'larger')).not.toBe(before);
  });

  test('does not change with a text, camera or hint', () => {
    const changed = print((l) => {
      l.title = 'other';
      l.rules[0].text = 'other';
      l.passes[0].camera = [];
      l.passes[0].beats = [];
    });
    expect(changed).toBe(print());
  });
});

describe('the number lists', () => {
  /** Add new numbers here at each release. None may change or be used again. */
  const released = {
    cards: 'angledBay straightBack reverseBay narrowGate betweenCars festivalGround slope ferry busStand',
    vehicles: 'small larger scooter motorcycle auto electricAuto goodsAuto bus schoolBus van lorry goodsCarrier tipper',
    objects: 'wall bank building car scooter lorry bus auto cycle walker animal post cone kerb',
  } as const;

  test.each(Object.entries(released))('of %s only grow', (name, names) => {
    const list: Record<string, number> = numbers[name as keyof typeof released];
    names.split(' ').forEach((entry, i) => expect(list[entry]).toBe(i + 1));
    expect(new Set(Object.values(list)).size).toBe(Object.keys(list).length);
  });

  test('have room for every vehicle, and counts that only grow', () => {
    expect(Object.keys(numbers.vehicles).sort()).toEqual(Object.keys(VEHICLES).sort());
    expect(numbers.nicknames).toBeGreaterThanOrEqual(256);
    expect(numbers.questions).toBeGreaterThanOrEqual(30);
  });
});
