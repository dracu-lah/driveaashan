/** The data of every vehicle against published figures. */
import { describe, expect, it } from 'vitest';
import type { Vehicle } from '../../../src/sim/types.ts';
import { stepAutomatic } from '../../../src/sim/vehicle/automatic.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { DT, makeInput, makePlayer, road } from './drive.ts';
import { PUBLISHED, WAITING, type Published } from './published.ts';

const mismatches = new Map<string, string>();

function compare(name: string, got: number, published: number, within: number): void {
  if (Math.abs(got - published) > published * within) mismatches.set(name, `${got.toFixed(2)}, published ${published}`);
}

function atMost(name: string, got: number, most: number): void {
  if (got > most) mismatches.set(name, `${got.toFixed(2)}, at most ${most}`);
}

function within(name: string, got: number, [from, to]: [number, number]): void {
  if (got < from || got > to) mismatches.set(name, `${got}, published ${from} to ${to}`);
}

/** Full brake from `kmh` on a flat dry road, in the simulation. */
function brakingFrom(vehicle: Vehicle, kmh: number): number {
  const player = makePlayer(kmh);
  let metres = 0;
  while (player.speed > 0) metres += stepAutomatic(player, makeInput({ brake: 1 }), vehicle, road(), DT);
  return metres;
}

/** Full accelerator from rest until `until` km/h or five minutes. Returns km/h and seconds. */
function drive(vehicle: Vehicle, until = Infinity): { kmh: number; seconds: number } {
  const player = makePlayer();
  let seconds = 0;
  for (; seconds < 300 && player.speed * 3.6 < until; seconds += DT) {
    stepAutomatic(player, makeInput({ throttle: 1 }), vehicle, road(), DT);
  }
  return { kmh: player.speed * 3.6, seconds };
}

function gearSpeed(vehicle: Vehicle, gear: number, rpm: number): number {
  return (((rpm / 60) * 2 * Math.PI * vehicle.wheelRadius) / (vehicle.gears[gear] * vehicle.finalDrive)) * 3.6;
}

function loaded(vehicle: Vehicle): Vehicle {
  return { ...vehicle, mass: vehicle.mass + vehicle.loads!.find((load) => load.id === 'full')!.mass };
}

function sizes(id: string, v: Vehicle, p: Published): void {
  compare(`${id} overhangs and wheelbase`, v.frontOverhang + v.wheelbase + v.rearOverhang, p.length, 0.01);
  compare(`${id} length`, v.length, p.length, 0.01);
  const rearRadius = v.wheelbase / Math.tan(v.deltaLock);
  const turn = Math.hypot(rearRadius + v.trackFront / 2, v.wheelbase);
  compare(`${id} turning radius`, turn, p.turnRadius, 0.02);
  if (p.offTracking) {
    const [radius, cut] = p.offTracking;
    compare(`${id} off-tracking`, radius - Math.sqrt(radius ** 2 - v.wheelbase ** 2), cut, 0.03);
  }
  if (p.lockCut) {
    // One front wheel: it is itself the middle of the front axle.
    const front = v.trackFront === 0 ? turn : Math.hypot(rearRadius, v.wheelbase);
    compare(`${id} rear cut at full lock`, front - rearRadius, p.lockCut, 0.05);
  }
  if (p.tailSwing) {
    const side = rearRadius + v.width / 2;
    compare(`${id} tail swing`, Math.hypot(side, v.rearOverhang) - side, p.tailSwing, 0.1);
  }
}

function speeds(id: string, v: Vehicle, p: Published): void {
  if (p.gearRanges) {
    expect(p.gearRanges.length).toBe(v.gears.length);
    p.gearRanges.forEach(([, to], gear) => {
      if (Number.isFinite(to)) atMost(`${id} gear ${gear + 1} range`, to, gearSpeed(v, gear, p.ratedRpm!));
    });
  }
  p.gearRanges?.slice(1).forEach(([from], i) => {
    within(`${id} change up from ${i + 1}`, v.gearControl.up[i], [from, p.gearRanges![i][1]]);
  });
  p.downRanges?.forEach((range, i) => within(`${id} change down to ${i + 1}`, v.gearControl.down[i], range));
  if (!p.topSpeed) return;
  atMost(`${id} top gear reaches`, p.topSpeed * 0.99, gearSpeed(v, v.gears.length - 1, p.ratedRpm!));
  compare(`${id} top speed`, drive(v).kmh, p.topSpeed, 0.1);
}

function stopping(id: string, v: Vehicle, p: Published): void {
  for (const [kmh, metres] of p.braking ?? []) compare(`${id} braking from ${kmh}`, brakingFrom(v, kmh), metres, 0.05);
  for (const [kmh, metres] of p.law ?? []) atMost(`${id} rule 96 from ${kmh}`, brakingFrom(v, kmh), metres);
}

for (const [id, published] of Object.entries(PUBLISHED)) {
  sizes(id, VEHICLES[id], published);
  speeds(id, VEHICLES[id], published);
  stopping(id, VEHICLES[id], published);
}
const { lorry } = VEHICLES;
if (brakingFrom(loaded(lorry), 30) < brakingFrom(lorry, 30) * 1.2) {
  mismatches.set('lorry loaded braking', 'the same distance loaded and empty');
}

describe('published figures', () => {
  it('has a row for every vehicle and no other', () => {
    expect(Object.keys(PUBLISHED).sort()).toEqual(Object.keys(VEHICLES).sort());
  });

  it('matches everywhere except what waits for a family step', () => {
    const unexplained = [...mismatches].filter(([name]) => !(name in WAITING));
    expect(unexplained).toEqual([]);
  });

  it.each(Object.entries(WAITING))('%s still differs: %s', (name) => {
    expect(mismatches.get(name)).toBeDefined();
  });

  it('changes every gear below the top of the gear it leaves', () => {
    for (const [id, v] of Object.entries(VEHICLES)) {
      const rpm = PUBLISHED[id].ratedRpm ?? v.engine.peakRpm;
      v.gearControl.up.slice(0, v.gears.length - 1).forEach((kmh, gear) => expect(kmh, id).toBeLessThan(gearSpeed(v, gear, rpm)));
    }
  });

  it('loaded, the lorry takes at least twice as long to 30', () => {
    expect(drive(loaded(lorry), 30).seconds).toBeGreaterThan(2 * drive(lorry, 30).seconds);
  });
});
