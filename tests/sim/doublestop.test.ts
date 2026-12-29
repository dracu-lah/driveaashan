import { describe, expect, test } from 'vitest';
import { createFrame, createRecorder } from '../../src/sim/recorder.ts';
import type { ActorSpec, DriveInput, Point2, SimEvent, VehicleId } from '../../src/sim/types.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import { playerOutline } from '../../src/sim/vehicle/shape.ts';
import { DT, type Sim } from '../../src/sim/world.ts';
import { placeFootprint } from '../../src/sim/contact.ts';
import { ACTOR_SHAPES } from '../../src/sim/traffic.ts';
import { input, loadLevel, sim as shipped } from '../drive/scene.ts';
import { run, scene, type Scene } from './rules/straight.ts';

/** A vehicle standing until the learner comes, then keeping its line. */
const other = (part: Partial<ActorSpec> = {}): ActorSpec => ({
  id: 'o', type: 'car', heading: 'oncoming', t: -0.75, parkedAt: { piece: 'S', s: 120 }, speedKmh: 25, after: 'walkOn', ...part,
});

/** Head on in the learner's lane: the other driver is over the centre line, and runs at the learner. */
function meeting(part: Scene = {}, actor: Partial<ActorSpec> = {}, drive: Parameters<typeof scene>[1] = {}): Sim {
  return scene({ kmh: 30, actors: [other(actor)], level: { doubleStop: true }, pass: PASS, ...part }, drive);
}

const PASS: Scene['pass'] = { beats: [{ when: { after: 0.1 }, do: [{ send: 'o', go: 'walkOn' }] }] };
/** The built-in keep-left freeze would come first; this level only notes it. */
const NOTED: Scene['rules'] = [{ type: 'rightHalf', then: 'note', text: 'x' }];
const oncoming: Partial<ActorSpec> = { parkedAt: { piece: 'S', s: 150 }, t: 1.2 };
const cruise: Partial<DriveInput> = { throttle: 0.4 };

/** Smallest distance between the outlines, 0 if they touch. */
function apart(a: Point2[], b: Point2[]): number {
  let best = Infinity;
  for (const [from, to] of [[a, b], [b, a]]) {
    for (const p of from) {
      for (let j = 0, k = to.length - 1; j < to.length; k = j++) {
        const dx = to[j].x - to[k].x;
        const dz = to[j].z - to[k].z;
        const s = Math.max(0, Math.min(1, ((p.x - to[k].x) * dx + (p.z - to[k].z) * dz) / (dx * dx + dz * dz)));
        best = Math.min(best, Math.hypot(p.x - to[k].x - s * dx, p.z - to[k].z - s * dz));
      }
    }
  }
  return best;
}

function room(sim: Sim): number {
  const { world } = sim;
  const actor = world.actors[0];
  const { front, rear, width } = ACTOR_SHAPES[actor.type];
  const theirs = placeFootprint(
    [[-width / 2, front], [width / 2, front], [width / 2, -rear], [-width / 2, -rear]],
    actor.x, actor.z, actor.heading, [0, 1, 2, 3].map(() => ({ x: 0, z: 0 })),
  );
  return apart(playerOutline(world.player, world.vehicle), theirs);
}

/** Drives until the instructor has stopped everything, or `seconds` pass. */
function drive(sim: Sim, pedals: Partial<DriveInput> = cruise, seconds = 30): { events: SimEvent[]; least: number } {
  const events: SimEvent[] = [];
  let least = Infinity;
  for (let i = 0; i < seconds / DT && sim.world.phase === 'driving' && sim.world.doubleStop.stage !== 'stopped'; i++) {
    sim.step(input(pedals));
    events.push(...sim.world.events);
    least = Math.min(least, room(sim));
  }
  return { events, least };
}

const stages = (events: SimEvent[]): string[] => events.flatMap((e) => (e.type === 'doubleStop' ? [e.stage] : []));
const touched = (events: SimEvent[]): boolean => events.some((e) => e.type === 'contact');

describe('Double Stop', () => {
  test.each([
    { heading: 'oncoming' as const, type: 'car' as const },
    { heading: 'oncoming' as const, type: 'bus' as const },
    { heading: 'oncoming' as const, type: 'scooter' as const },
    { heading: 'oncoming' as const, type: 'lorry' as const },
  ])('stops both short of a $type over the centre line, and we did well', ({ heading, type }) => {
    const sim = meeting({}, { ...oncoming, heading, type });
    const { events, least } = drive(sim, {});
    expect(stages(events)).toEqual(['brake', 'stopped']);
    expect(touched(events)).toBe(false);
    expect(least).toBeGreaterThanOrEqual(0.5);
    expect(sim.world.player.speed).toBe(0);
    expect(sim.world.actors[0].speed).toBe(0);
    expect(sim.world.doubleStop).toMatchObject({ actor: 'o', fault: 'other', learner: [], other: ['overCentreLine'] });
    expect(sim.world.phase).toBe('driving');
    expect(sim.world.rewinds).toBe(0);
  });

  const ids = Object.keys(VEHICLES) as VehicleId[];
  test.each(ids.filter((id) => VEHICLES[id].family === 'twoWheeler'))('never brakes a %s: no instructor sits beside a rider', (vehicle) => {
    const { events } = drive(meeting({ kmh: 35 }, oncoming, { vehicle }));
    expect(stages(events)).toEqual([]);
  });

  test.each(ids.filter((id) => VEHICLES[id].family !== 'twoWheeler'))('leaves 0.5 m in a %s, in the rain too', (vehicle) => {
    const sim = meeting({ kmh: 35 }, oncoming, { vehicle });
    const { events, least } = drive(sim);
    expect(stages(events)).toEqual(['brake', 'stopped']);
    expect(least).toBeGreaterThanOrEqual(0.5);
    const wet = meeting({ kmh: 35, pass: { ...PASS, variants: [{ id: 'v', weight: 1, weather: 'rain', actors: [other(oncoming)] }] } }, {}, { vehicle });
    const rained = drive(wet);
    expect(stages(rained.events)).toEqual(['brake', 'stopped']);
    expect(rained.least).toBeGreaterThanOrEqual(0.5);
  });

  test('with gears too', () => {
    const sim = meeting({}, oncoming, { gearbox: 'manual' });
    const { events, least } = drive(sim, {});
    expect(stages(events)).toEqual(['brake', 'stopped']);
    expect(sim.world.player.stalled).toBe(false);
    expect(least).toBeGreaterThanOrEqual(0.5);
  });

  test('the learner over the centre line had a part, and rewinds', () => {
    const sim = meeting({ rules: NOTED, t: 0.9 }, { parkedAt: { piece: 'S', s: 150 }, t: -1.2 });
    drive(sim);
    expect(sim.world.doubleStop).toMatchObject({ fault: 'learner', other: [] });
    expect(sim.world.doubleStop.learner).toContain('overCentreLine');
    expect(sim.world.phase).toBe('rewind');
    expect(sim.world.rewinds).toBe(1);
  });

  test('both at fault down the middle', () => {
    const sim = meeting({ rules: NOTED, t: 0.2 }, { parkedAt: { piece: 'S', s: 150 }, t: 0.2 });
    drive(sim);
    expect(sim.world.doubleStop.fault).toBe('both');
  });

  test('driving at a standing vehicle is the learner’s', () => {
    const sim = meeting({ pass: {} }, { heading: 'same', t: -1.2, parkedAt: { piece: 'S', s: 100 } });
    const { least } = drive(sim);
    expect(sim.world.doubleStop.learner).toEqual(['droveAtStanding']);
    expect(least).toBeGreaterThanOrEqual(0.5);
  });

  test('after our good stop the other moves aside and we drive on, once a drive', () => {
    const sim = meeting({ width: 7 }, oncoming);
    drive(sim, {});
    const events = [...run(sim, 8, { brake: 1 }), ...run(sim, 8, cruise)];
    expect(stages(events)).toEqual([]);
    expect(touched(events)).toBe(false);
    expect(sim.world.player.speed).toBeGreaterThan(1);
    sim.restart();
    expect(sim.world.doubleStop.stage).toBe('none');
    expect(stages(drive(sim, {}).events)).toEqual([]);
  });

  test.each(['walker', 'animal'] as const)('never for a %s', (type) => {
    const sim = meeting({}, { type, heading: 'same', t: -1.2, parkedAt: { piece: 'S', s: 100 }, speedKmh: 0 });
    expect(stages(drive(sim, cruise, 12).events)).toEqual([]);
  });

  test('never in a quiet zone', () => {
    const sim = meeting({ level: { doubleStop: true, quiet: [{ piece: 'S', from: 0, to: 300 }] } }, oncoming);
    expect(stages(drive(sim).events)).toEqual([]);
  });

  test('off unless the level asks, or while it rests', () => {
    expect(stages(drive(meeting({ level: {} }, oncoming)).events)).toEqual([]);
    const resting = scene({ kmh: 30, actors: [other(oncoming)], pass: PASS, level: { doubleStop: true } }, {}, { doubleStopResting: true });
    expect(stages(drive(resting).events)).toEqual([]);
  });

  test('when there is no longer room, nothing is faked', () => {
    // It starts too close to have been in view for a second before the last moment.
    const sim = meeting({ kmh: 40 }, { parkedAt: { piece: 'S', s: 45 }, t: 1.2 });
    const { events } = drive(sim, cruise, 4);
    expect(stages(events)).toEqual([]);
  });

  // The other meeting variants of 1.3 and 1.4 pull aside, or are in view for too short a time.
  test.each([15, 25, 35])('stops short of the reversing van of level 1.3 at %i km/h', (kmh) => {
    const sim = shipped({ levelId: '1.3', pass: 'D', variant: 'van' }, { ...loadLevel('1.3').level, doubleStop: true, rules: [] });
    const events: SimEvent[] = [];
    let least = Infinity;
    while (sim.world.time < 40 && sim.world.doubleStop.stage !== 'stopped') {
      sim.step(input({ throttle: sim.world.player.speed * 3.6 < kmh ? 0.6 : 0 }));
      events.push(...sim.world.events);
      least = Math.min(least, room(sim));
    }
    expect(stages(events)).toEqual(['brake', 'stopped']);
    expect(touched(events)).toBe(false);
    expect(least).toBeGreaterThanOrEqual(0.5);
  });

  test('a recording replays the same', () => {
    const recorder = createRecorder();
    const first = meeting({ rules: NOTED, t: 0.9 }, { parkedAt: { piece: 'S', s: 150 }, t: -1.2 });
    const pedals = input(cruise);
    while (first.world.phase === 'driving') {
      first.step(pedals);
      recorder.push(first.world, pedals);
    }
    const second = meeting({ rules: NOTED, t: 0.9 }, { parkedAt: { piece: 'S', s: 150 }, t: -1.2 });
    const frame = createFrame();
    for (let i = 0; i < recorder.length; i++) second.step(recorder.read(i, frame).input);
    expect(second.world.player).toEqual(first.world.player);
    expect(second.world.actors).toEqual(first.world.actors);
    expect(second.world.doubleStop).toEqual(first.world.doubleStop);
  });
});
