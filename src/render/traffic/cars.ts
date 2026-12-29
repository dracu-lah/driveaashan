/**
 * Road vehicles, all our own unbranded shapes. Every origin is the middle of
 * the rear axle on the ground, which is what a sim position means.
 */
import { type BufferGeometry, Group, type Mesh, Shape, ShapeGeometry, Vector2 } from 'three';
import type { CarId } from '../../sim/types.ts';
import { CARS } from '../../sim/vehicle/index.ts';
import { type ModelColour, Parts, type Point, place, shared } from '../kit.ts';
import { LIVERY } from '../palette.ts';
import { addRider } from './people.ts';

export interface Size {
  length: number;
  /** Body width, without wing mirrors. */
  width: number;
  height: number;
  /** From the origin back to the tail. */
  rear: number;
}

/** Sizes of the vehicles that have no entry in the car data. */
export const VEHICLE_SIZES = {
  scooter: { length: 1.8, width: 0.7, height: 1.65, rear: 0.3 },
  cycle: { length: 1.75, width: 0.55, height: 1.7, rear: 0.35 },
  auto: { length: 2.65, width: 1.3, height: 1.72, rear: 0.4 },
  van: { length: 3.4, width: 1.45, height: 1.8, rear: 0.6 },
  lorry: { length: 7.2, width: 2.4, height: 3.0, rear: 1.8 },
  bus: { length: 10, width: 2.5, height: 3.1, rear: 2.6 },
} satisfies Record<string, Size>;

export function arch(centre: number, radius: number, floor: number): Point[] {
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const a = Math.PI - (Math.PI * i) / 6;
    return [centre + Math.cos(a) * radius, floor + Math.sin(a) * radius];
  });
}

/** Cuts the listed corners of a profile, so it reads as round without smooth shading. */
export function soft(points: Point[], cut: number, at: number[]): Point[] {
  return points.flatMap((point, i): Point[] => {
    if (!at.includes(i)) return [point];
    const towards = ([f, y]: Point): Point => {
      const k = Math.min(0.45, cut / Math.hypot(f - point[0], y - point[1]));
      return [point[0] + (f - point[0]) * k, point[1] + (y - point[1]) * k];
    };
    return [towards(points.at(i - 1)!), towards(points[(i + 1) % points.length]!)];
  });
}

/** A small painted flower on a face that looks along z. */
export function flower(p: Parts, x: number, y: number, z: number, size: number): void {
  for (const turn of [0, Math.PI / 4]) p.box(LIVERY.lorry.flower, size, size, 0.012, x, y, z, 0, 0, turn);
  p.box(LIVERY.lorry.heart, size * 0.4, size * 0.4, 0.018, x, y, z, 0, 0, Math.PI / 4);
}

/** Pulls the sides in above `from`, so the shape is not a box seen from behind. */
function taper(from: number, rise: number, amount: number): (g: BufferGeometry) => void {
  return (g) => {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = Math.min(1, Math.max(0, (p.getY(i) - from) / rise));
      p.setX(i, p.getX(i) * (1 - amount * k));
    }
  };
}

function carBody(p: Parts, id: CarId, paint: ModelColour): void {
  const car = CARS[id];
  const nose = car.wheelbase + car.frontOverhang;
  const tail = -car.rearOverhang;
  const half = car.width / 2;
  const top = car.height;
  const gap = car.wheelRadius + 0.06;
  const cowl = car.wheelbase - 0.32;
  const floor = 0.24;

  const shell: Point[] = [
    [tail + 0.04, floor], ...arch(0, gap, floor), ...arch(car.wheelbase, gap, floor),
    [nose - 0.06, floor], [nose, 0.48], [nose - 0.04, 0.74], [nose - 0.24, 0.84],
    [cowl, 0.97], [tail + 0.1, 1.04], [tail, 0.84],
  ];
  p.side(paint, soft(shell, 0.08, [shell.length - 1, shell.length - 2]), car.width);

  // The roof line tells the two apart: arched and sloping, or long and flat with a lip.
  const roof: Point[] = id === 'small'
    ? [[1.42, top - 0.07], [0.95, top], [0.35, top - 0.01], [tail + 0.26, top - 0.11]]
    : [[1.45, top - 0.05], [1.1, top], [tail + 0.18, top - 0.02], [tail + 0.08, top - 0.07]];
  // The glass stops just under the roof skin, so the two never share a face.
  const under = roof.map(([f, y]): Point => [f, y - 0.03]);
  p.side('glass', [[cowl - 0.03, 0.95], ...under, [tail + 0.05, 1.0]], car.width - 0.13, 0, taper(1.0, 0.55, 0.2));
  p.side(paint, [...roof.map(([f, y]): Point => [f, y - 0.07]), ...roof.toReversed()], car.width - 0.05, 0, taper(1.0, 0.55, 0.2));
  if (id === 'larger') p.box(paint, car.width - 0.3, 0.045, 0.26, 0, top - 0.09, -(tail + 0.16));

  for (const s of [-1, 1]) {
    const x = s * (half - 0.07);
    const high = x * 0.82;
    const [a, b] = [roof[0]!, roof.at(-1)!];
    p.bar(paint, [x, 0.97, -cowl], [high, a[1] - 0.03, -a[0]], 0.075);
    p.bar('dark', [x, 1.0, -0.95], [high, top - 0.06, -0.92], 0.075);
    p.bar(paint, [x, 1.02, -(tail + 0.22)], [high, b[1] - 0.03, -(b[0] + 0.05)], id === 'small' ? 0.19 : 0.15);
    p.box('dark', 0.02, 0.09, car.wheelbase - 2 * gap, s * half, floor + 0.06, -car.wheelbase / 2);
    p.box('dark', 0.015, 0.035, 0.16, s * half, 0.82, -0.75);
    // Own lamps: a thin level bar in front, a low flat block at the back.
    p.box('lamp', 0.3, 0.06, 0.05, s * (half - 0.24), 0.64, -(nose - 0.035));
    p.box('red', 0.1, 0.22, 0.04, s * (half - 0.12), 0.86, -(tail + 0.01));
  }
  p.box('dark', 0.66, 0.13, 0.03, 0, 0.4, -(nose - 0.02));
  p.box('dark', car.width - 0.3, 0.1, 0.05, 0, 0.3, -(tail + 0.03));
  p.box('white', 0.42, 0.1, 0.012, 0, 0.55, -(nose - 0.006));
  p.box('white', 0.42, 0.12, 0.012, 0, 0.66, -(tail + 0.004));
}

function carWheels(id: CarId): [x: number, z: number][] {
  const { trackFront, trackRear, wheelbase } = CARS[id];
  const front = trackFront / 2;
  const rear = trackRear / 2;
  return [[-front, -wheelbase], [front, -wheelbase], [-rear, 0], [rear, 0]];
}

function wingMirrors(p: Parts, id: CarId, paint: ModelColour): void {
  const car = CARS[id];
  for (const s of [-1, 1]) {
    p.box(paint, 0.15, 0.12, 0.09, s * (car.width / 2 + 0.075), 1.06, -(car.wheelbase - 0.5));
  }
}

function sizeOfCar(id: CarId): Size {
  const car = CARS[id];
  return { length: car.length, width: car.width, height: car.height, rear: car.rearOverhang };
}

/**
 * The player's car, 5 draw calls. `userData.wheels` lists front left, front
 * right, rear left, rear right: turn `rotation.y` to steer, the child's
 * `rotation.x` to roll.
 */
export function makePlayerCar(id: CarId, paint: ModelColour = 'teal'): Group {
  const body = new Parts();
  carBody(body, id, paint);
  wingMirrors(body, id, paint);
  const car = body.group('playerCar');
  const { wheelRadius, tyreWidth } = CARS[id];
  car.userData.wheels = carWheels(id).map(([x, z]) => {
    const mesh = shared(`wheel:${id}:${Math.sign(x)}`, (): Mesh => {
      const one = new Parts();
      one.wheel(wheelRadius, tyreWidth, x, 0);
      const built = one.mesh('wheel');
      built.geometry.translate(-x, -wheelRadius, 0);
      return built;
    });
    const pivot = new Group();
    pivot.position.set(x, wheelRadius, z);
    pivot.add(mesh);
    car.add(pivot);
    return pivot;
  });
  car.userData.size = sizeOfCar(id);
  return car;
}

function finish(p: Parts, name: string, size: Size): Group {
  const g = p.group(name);
  g.userData.size = size;
  return g;
}

/** The same two shapes standing still, 1 draw call. */
export function makeParkedCar(id: CarId = 'small', paint: ModelColour = 'silver'): Group {
  return shared(`parkedCar:${id}:${paint}`, () => buildParkedCar(id, paint));
}

function buildParkedCar(id: CarId, paint: ModelColour): Group {
  const p = new Parts();
  carBody(p, id, paint);
  wingMirrors(p, id, paint);
  for (const [x, z] of carWheels(id)) p.wheel(CARS[id].wheelRadius, CARS[id].tyreWidth, x, z);
  return finish(p, 'parkedCar', sizeOfCar(id));
}

/** `ridden: false` leaves the seat empty, for a model that brings its own riders. */
export function makeScooter(paint: ModelColour = 'maroon', ridden = true): Group {
  return shared(`scooter:${paint}:${ridden}`, () => buildScooter(paint, ridden));
}

function buildScooter(paint: ModelColour, ridden: boolean): Group {
  const p = new Parts();
  const r = 0.22;
  for (const f of [0, 1.22]) p.wheel(r, 0.11, 0, -f);
  p.side(paint, [[-0.3, 0.42], [-0.26, 0.74], [0.1, 0.8], [0.52, 0.72], [0.52, 0.3], [0.24, 0.3], [0.12, 0.47], [-0.1, 0.5]], 0.32);
  p.box('dark', 0.26, 0.07, 0.6, 0, 0.82, -0.18);
  p.box(paint, 0.34, 0.07, 0.5, 0, 0.3, -0.72);
  p.side(paint, [[0.9, 0.28], [1.04, 0.28], [1.1, 0.96], [0.98, 0.98]], 0.34);
  p.side(paint, [[1.04, 0.42], [1.34, 0.4], [1.44, 0.52], [1.14, 0.56]], 0.16);
  p.bar('dark', [0, 0.95, -1.04], [0, 1.08, -1.0], 0.07);
  p.box('dark', 0.64, 0.045, 0.05, 0, 1.08, -1.0);
  p.box('lamp', 0.13, 0.08, 0.04, 0, 1.0, -1.12);
  p.box('red', 0.16, 0.07, 0.03, 0, 0.66, 0.29);
  if (ridden) addRider(p, 0.24, 0.84, 'shirtSky', 'white');
  return finish(p, 'scooter', VEHICLE_SIZES.scooter);
}

export function makeCycle(): Group {
  return shared('cycle', () => buildCycle());
}

function buildCycle(): Group {
  const p = new Parts();
  const r = 0.33;
  for (const f of [0, 1.07]) {
    p.ring('tyre', r - 0.02, 0.022, place(0, r, -f, 0, Math.PI / 2));
    p.box('silver', 0.012, 2 * r - 0.08, 0.012, 0, r, -f);
    p.box('silver', 0.012, 0.012, 2 * r - 0.08, 0, r, -f);
  }
  const hub: [number, number, number] = [0, r, 0];
  const crank: [number, number, number] = [0, 0.3, -0.42];
  const seat: [number, number, number] = [0, 0.86, -0.3];
  const head: [number, number, number] = [0, 0.82, -0.9];
  for (const [a, b] of [[hub, crank], [hub, seat], [crank, seat], [crank, head], [seat, head], [head, [0, r, -1.07]]] as const) {
    p.bar('green', [...a], [...b], 0.04);
  }
  p.bar('dark', [...head], [0, 1.02, -0.86], 0.035);
  p.box('dark', 0.55, 0.035, 0.035, 0, 1.02, -0.86);
  p.box('dark', 0.13, 0.05, 0.24, 0, 0.89, -0.3);
  addRider(p, 0.32, 0.89, 'shirtPink', 'blue');
  return finish(p, 'cycle', VEHICLE_SIZES.cycle);
}

/** `goods` swaps the passenger tub and roof for a cab and an open load bed. */
export function makeAutoRickshaw(goods = false): Group {
  return shared(`auto:${goods}`, () => buildAutoRickshaw(goods));
}

function buildAutoRickshaw(goods: boolean): Group {
  const p = new Parts();
  const size = VEHICLE_SIZES.auto;
  const r = 0.21;
  const front = 1.95;
  for (const x of [-0.56, 0.56]) p.wheel(r, 0.13, x, 0);
  p.wheel(r, 0.11, 0, -front);
  const { body, top } = LIVERY.auto;
  if (goods) goodsBed(p, size.width);
  else passengerTub(p, size.width);
  const snout: Point[] = [[1.62, 0.3], [1.74, 0.3], [1.78, 0.5], [2.12, 0.5], [2.25, 0.66], [2.14, 0.98], [1.78, 1.06], [1.62, 0.9]];
  p.side(body, soft(snout, 0.1, [4, 5, 6]), 0.66);
  // A yellow apron over the black nose.
  p.box(top, 0.7, 0.14, 0.1, 0, 0.92, -2.14, -0.3);
  if (goods) p.side('green', [[0.75, 1.5], [0.85, 1.66], [1.6, 1.68], [1.8, 1.56], [1.74, 1.5], [0.75, 1.46]], 1.0);
  else passengerRoof(p, size);
  p.box('glass', 0.86, 0.42, 0.03, 0, 1.28, -1.75, 0.12);
  for (const s of [-1, 1]) {
    p.bar('dark', [s * 0.45, 0.95, -1.78], [s * 0.45, 1.56, -1.7], 0.05);
    p.box('red', 0.09, 0.14, 0.03, s * 0.5, 0.72, 0.39);
    if (goods) continue;
    p.bar('dark', [s * 0.61, 1.0, -0.38], [s * 0.6, 1.55, -0.36], 0.05);
    p.box(top, 0.025, 0.16, 0.92, s * (size.width / 2 - 0.004), 0.84, 0.02);
  }
  if (!goods) p.box('brown', 0.95, 0.12, 0.42, 0, 0.66, 0.02);
  p.box('lamp', 0.16, 0.11, 0.04, 0, 0.8, -2.23);
  if (!goods) p.box(top, size.width - 0.04, 0.12, 0.02, 0, 0.92, 0.405);
  p.bar('shirtLeaf', [0, 0.66, -1.12], [0, 1.18, -1.18], 0.28);
  p.ball('skin', 0.12, 0, 1.36, -1.2);
  p.box('dark', 0.5, 0.04, 0.04, 0, 0.98, -1.55);
  return finish(p, 'auto', size);
}

/** Rear tub, open middle, rounded nose over the single wheel. */
function passengerTub(p: Parts, width: number): void {
  const tub: Point[] = [[-0.4, 0.32], ...arch(0, 0.27, 0.24), [0.55, 0.3], [0.55, 0.62], [0.42, 0.72], [0.42, 1.02], [-0.36, 1.02], [-0.4, 0.8]];
  p.side(LIVERY.auto.body, soft(tub, 0.1, [tub.length - 1, tub.length - 2]), width);
  p.box('dark', 1.0, 0.07, 1.2, 0, 0.32, -1.05);
}

function passengerRoof(p: Parts, size: Size): void {
  const hood: Point[] = [[-0.4, 1.56], [-0.3, 1.68], [0.3, size.height], [1.5, size.height - 0.03], [1.8, 1.56], [1.74, 1.52], [-0.38, 1.5]];
  p.side(LIVERY.auto.top, soft(hood, 0.14, [1, 3, 4]), size.width - 0.06, 0, taper(1.45, 0.25, 0.3));
  p.side(LIVERY.auto.body, [[-0.4, 1.0], [-0.4, 1.54], [-0.3, 1.54], [-0.3, 1.0]], size.width - 0.08);
  // The back curtain keeps a yellow hem, under the rear window.
  p.box(LIVERY.auto.top, size.width - 0.08, 0.1, 0.02, 0, 1.45, 0.405);
  p.box('glass', 0.5, 0.2, 0.02, 0, 1.24, 0.405);
}

function goodsBed(p: Parts, width: number): void {
  p.box('green', width, 0.1, 1.45, 0, 0.55, -0.25);
  for (const s of [-1, 1]) p.box('green', 0.07, 0.42, 1.45, s * (width / 2 - 0.035), 0.8, -0.25);
  for (const z of [-0.95, 0.45]) p.box('green', width, 0.42, 0.07, 0, 0.8, z);
  p.box('green', 0.7, 0.62, 0.08, 0, 1.2, -1.02);
  p.box('dark', 1.0, 0.07, 0.6, 0, 0.32, -1.3);
}

export function makeVan(paint: ModelColour = 'cream'): Group {
  return shared(`van:${paint}`, () => buildVan(paint));
}

function buildVan(paint: ModelColour): Group {
  const p = new Parts();
  const size = VEHICLE_SIZES.van;
  const r = 0.26;
  const wb = 2.0;
  const nose = size.length - size.rear;
  for (const x of [-0.63, 0.63]) for (const z of [0, -wb]) p.wheel(r, 0.15, x, z);
  const shell: Point[] = [
    [-size.rear, 0.3], ...arch(0, 0.32, 0.25), ...arch(wb, 0.32, 0.25),
    [nose, 0.3], [nose, 0.82], [nose - 0.34, 1.06], [nose - 0.72, size.height - 0.04],
    [nose - 0.95, size.height], [-size.rear + 0.08, size.height], [-size.rear, size.height - 0.14],
  ];
  p.side(paint, soft(shell, 0.2, [shell.length - 8, shell.length - 1]), size.width);
  for (const s of [-1, 1]) {
    const x = s * (size.width / 2);
    p.side('glass', [[1.62, 1.12], [2.4, 1.12], [2.1, 1.62], [1.62, 1.62]], 0.02, x);
    p.box('glass', 0.02, 0.48, 0.86, x, 1.38, -0.98);
    p.box('glass', 0.02, 0.48, 0.74, x, 1.38, -0.04);
    p.box('dark', 0.08, 0.15, 0.08, s * (size.width / 2 + 0.08), 1.16, -2.4);
    p.box('lamp', 0.24, 0.07, 0.03, s * 0.46, 0.66, -(nose + 0.002));
    p.box('red', 0.08, 0.26, 0.03, s * 0.64, 0.86, size.rear + 0.002);
  }
  p.bar('glass', [0, 1.12, -(nose - 0.42)], [0, 1.6, -(nose - 0.66)], 0.04);
  p.box('glass', size.width - 0.2, 0.56, 0.02, 0, 1.36, -(nose - 0.52), 0.47);
  p.box('glass', size.width - 0.3, 0.42, 0.02, 0, 1.4, size.rear + 0.004);
  p.box('dark', size.width - 0.1, 0.14, 0.04, 0, 0.38, -(nose + 0.002));
  return finish(p, 'van', size);
}

/** A painted header board over the windscreen: arched, framed, a flower at each end. `f` is its front face. */
export function headBoard(p: Parts, f: number, y: number, width: number): void {
  const { board, frame, flower: cream } = LIVERY.lorry;
  const arched = (w: number, h: number): Point[] => [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.6], [w / 5, h], [-w / 5, h], [-w / 2, h * 0.6]];
  for (const [colour, w, h, lift, proud] of [[frame, width, 0.52, 0, 0], [board, width - 0.16, 0.36, 0.08, 0.012]] as const) {
    const shape = new Shape(arched(w, h).map(([x, up]) => new Vector2(x, y + lift + up)));
    p.add(new ShapeGeometry(shape), colour, place(0, 0, -(f + 0.03 + proud)));
    p.add(new ShapeGeometry(shape), colour, place(0, 0, -(f - proud), 0, Math.PI));
  }
  p.box(cream, width * 0.3, 0.1, 0.012, 0, y + 0.24, -(f + 0.05));
  for (const s of [-1, 1]) flower(p, s * width * 0.31, y + 0.23, -(f + 0.055), 0.15);
}

export function makeTrafficLorry(paint: ModelColour = LIVERY.lorry.body): Group {
  return shared(`lorry:${paint}`, () => buildLorry(paint));
}

function buildLorry(paint: ModelColour): Group {
  const p = new Parts();
  const size = VEHICLE_SIZES.lorry;
  const r = 0.5;
  const wb = 4.2;
  const nose = size.length - size.rear;
  for (const x of [-0.98, 0.98]) for (const z of [0, -wb]) p.wheel(r, 0.3, x, z);
  p.box('dark', 1.1, 0.26, size.length - 0.3, 0, 0.82, -(nose - size.rear) / 2);
  // Cab with a flat face.
  const cab: Point[] = [[wb - 0.62, 0.95], ...arch(wb, 0.6, 0.45), [nose, 0.55], [nose, 1.85], [nose - 0.12, 2.6], [nose - 0.34, 2.72], [wb - 0.62, 2.72]];
  p.side(paint, soft(cab, 0.14, [cab.length - 2, cab.length - 3]), size.width - 0.1);
  p.box('glass', size.width - 0.35, 0.62, 0.03, 0, 2.18, -(nose - 0.055), 0.16);
  headBoard(p, nose - 0.12, 2.5, size.width - 0.14);
  p.box(LIVERY.lorry.flower, size.width - 0.12, 0.13, 0.02, 0, 1.72, -(nose + 0.008));
  p.box(LIVERY.lorry.heart, size.width - 0.12, 0.09, 0.02, 0, 1.59, -(nose + 0.008));
  // Planked load body, higher than the cab.
  const back = -size.rear;
  const front = wb - 0.8;
  const mid = -(back + front) / 2;
  const { plank, band } = LIVERY.lorry;
  p.box(plank, size.width, 0.14, front - back, 0, 1.12, mid);
  for (const s of [-1, 1]) {
    for (const y of [1.42, 1.88, 2.34]) p.box(y === 1.88 ? band : plank, 0.08, 0.36, front - back, s * (size.width / 2 - 0.04), y, mid);
    for (const f of [back + 0.06, (back + front) / 2, front - 0.06]) p.box('dark', 0.1, 1.45, 0.1, s * (size.width / 2 - 0.05), 1.86, -f);
    p.box('glass', 0.02, 0.6, 0.75, s * (size.width / 2 - 0.045), 2.15, -(nose - 0.75));
    p.box('dark', 0.1, 0.34, 0.14, s * (size.width / 2 + 0.06), 2.1, -(nose - 0.15));
    p.box('lamp', 0.22, 0.14, 0.03, s * 0.82, 0.9, -(nose + 0.002));
    p.box('red', 0.22, 0.14, 0.03, s * 0.9, 0.9, -(back + 0.02));
  }
  for (const f of [back + 0.04, front - 0.04]) p.box(plank, size.width - 0.1, 1.3, 0.08, 0, 1.84, -f);
  // The tailboard: a painted panel with three flowers of our own.
  p.box(LIVERY.lorry.frame, size.width - 0.3, 0.6, 0.02, 0, 1.84, -(back - 0.006));
  p.box(band, size.width - 0.46, 0.44, 0.02, 0, 1.84, -(back - 0.012));
  for (const x of [-0.62, 0, 0.62]) flower(p, x, 1.84, -(back - 0.03), x ? 0.22 : 0.3);
  p.box('straw', size.width - 0.3, 0.5, front - back - 0.3, 0, size.height - 0.25, mid);
  p.box('dark', size.width - 0.05, 0.28, 0.12, 0, 0.72, -(nose - 0.06));
  return finish(p, 'lorry', size);
}

export function makeTrafficBus(paint: ModelColour = LIVERY.bus.body): Group {
  return shared(`bus:${paint}`, () => buildBus(paint));
}

function buildBus(paint: ModelColour): Group {
  const p = new Parts();
  const size = VEHICLE_SIZES.bus;
  const r = 0.5;
  const wb = 5.2;
  const nose = size.length - size.rear;
  const half = size.width / 2;
  for (const x of [-1.03, 1.03]) for (const z of [0, -wb]) p.wheel(r, 0.3, x, z);
  p.side(paint, [
    [-size.rear, 0.6], ...arch(0, 0.6, 0.45), ...arch(wb, 0.6, 0.45), [nose, 0.55], [nose, 1.45], [-size.rear, 1.45],
  ], size.width);
  p.side('glass', [[-size.rear, 1.45], [nose, 1.45], [nose - 0.14, 2.5], [-size.rear, 2.5]], size.width - 0.06);
  const { roof, band, stripe, trim } = LIVERY.bus;
  const crown: Point[] = [[-size.rear, 2.5], [nose - 0.14, 2.5], [nose - 0.22, 2.95], [nose - 0.6, size.height], [-size.rear + 0.25, size.height], [-size.rear, 2.9]];
  p.side(roof, soft(crown, 0.3, [2, 3, 4, 5]), size.width);
  for (const s of [-1, 1]) {
    for (let f = -size.rear + 0.06; f < nose - 1; f += 1.05) p.box('cream', 0.04, 1.06, 0.12, s * (half - 0.02), 1.98, -f);
    // Two level bands that sweep up to the window line at the back.
    for (const [colour, y, h, out] of [[band, 1.22, 0.2, 0.004], [stripe, 1.02, 0.14, 0.006]] as const) {
      p.box(colour, 0.02, h, size.length - 2.4, s * (half + out), y, -(nose - size.length / 2 + 1.1));
      p.bar(colour, [s * (half + out - 0.01), y, size.rear - 2.3], [s * (half + out - 0.01), y + 0.34, size.rear - 0.3], h * 0.9);
    }
    p.box('dark', 0.09, 0.45, 0.16, s * (half + 0.1), 2.0, -(nose - 0.02));
    p.box('lamp', 0.26, 0.14, 0.03, s * 0.9, 0.85, -(nose + 0.002));
    p.box('red', 0.16, 0.3, 0.03, s * 1.05, 1.0, size.rear + 0.002);
  }
  // Doors are on the left, the kerb side.
  for (const f of [wb + 1.3, -1.2]) p.box('dark', 0.03, 1.95, 0.85, -half, 1.48, -f);
  p.box('cream', 0.07, 1.05, 0.05, 0, 1.98, -(nose - 0.06), 0.13);
  // The destination board, with no words on it, between two painted flowers.
  p.box(trim, 2.2, 0.38, 0.03, 0, 2.72, -(nose - 0.17), 0.17);
  p.box('dark', 1.3, 0.24, 0.03, 0, 2.72, -(nose - 0.15), 0.17);
  for (const s of [-1, 1]) flower(p, s * 0.88, 2.72, -(nose - 0.13), 0.2);
  for (const [f, face] of [[nose + 0.006, -1], [-size.rear - 0.006, 1]] as const) {
    p.box(band, size.width - 0.08, 0.2, 0.012, 0, 1.3, -f);
    p.box(stripe, size.width - 0.08, 0.14, 0.012, 0, 1.11, -f);
    p.box(trim, size.width - 0.08, 0.07, 0.012, 0, 0.99, -f + face * 0.001);
  }
  p.box('dark', size.width - 0.1, 0.25, 0.08, 0, 0.66, -(nose - 0.035));
  p.box('glass', size.width - 0.5, 0.75, 0.02, 0, 1.95, size.rear + 0.004);
  return finish(p, 'bus', size);
}
