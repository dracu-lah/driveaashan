/**
 * The player's stage bus: the family of the bus in traffic, at the size in the
 * data, with two doors on the left that slide open and a blank name band.
 */
import type { PlayerState } from '../../sim/types.ts';
import { VEHICLES } from '../../sim/vehicle/index.ts';
import { arch, soft } from '../traffic/cars.ts';
import { createControlsView } from '../player/controlsView.ts';
import type { Parts, Point } from '../kit.ts';
import { LIVERY } from '../palette.ts';
import { heavyOutside, mesh } from './heavyBody.ts';
import { heavyCab } from './heavyCab.ts';
import type { PlayerVehicle, VehiclePart } from './index.ts';

const BUS = VEHICLES.bus;
const NOSE = BUS.wheelbase + BUS.frontOverhang;
const TAIL = -BUS.rearOverhang;
const HALF = BUS.width / 2;
/** Door openings on the left, from and to, ahead of the rear axle. */
const DOORS: [number, number][] = [[NOSE - 1.45, NOSE - 0.45], [-1.75, -0.8]];

function body(p: Parts): void {
  const { body: paint, roof, band, stripe, trim } = LIVERY.bus;
  const wb = BUS.wheelbase;
  p.side(paint, [[TAIL, 0.55], ...arch(0, 0.64, 0.5), ...arch(wb, 0.64, 0.5), [NOSE, 0.55], [NOSE, 1.5], [TAIL, 1.5]], BUS.width);
  p.side('glass', [[TAIL, 1.5], [NOSE, 1.5], [NOSE - 0.12, 2.6], [TAIL, 2.6]], BUS.width - 0.06);
  const crown: Point[] = [[TAIL, 2.6], [NOSE - 0.12, 2.6], [NOSE - 0.2, 3.02], [NOSE - 0.6, BUS.height], [TAIL + 0.25, BUS.height], [TAIL, 2.95]];
  p.side(roof, soft(crown, 0.3, [2, 3, 4, 5]), BUS.width);
  for (const s of [-1, 1]) {
    for (let f = TAIL + 0.06; f < NOSE - 1.6; f += 1.1) p.box('cream', 0.04, 1.1, 0.12, s * (HALF - 0.02), 2.05, -f);
    for (const [colour, y, h, out] of [[band, 1.28, 0.2, 0.004], [stripe, 1.07, 0.14, 0.006]] as const) {
      p.box(colour, 0.02, h, BUS.length - 2.4, s * (HALF + out), y, -(NOSE - BUS.length / 2 - 1.2 + 0.1));
      p.bar(colour, [s * (HALF + out - 0.01), y, -(TAIL + 2.3)], [s * (HALF + out - 0.01), y + 0.36, -(TAIL + 0.3)], h * 0.9);
    }
    p.bar('dark', [s * (HALF - 0.02), 2.55, -(NOSE - 0.15)], [s * (HALF + 0.17), 2.4, -(NOSE + 0.2)], 0.05);
    p.box('dark', 0.1, 0.48, 0.18, s * (HALF + 0.17), 2.16, -(NOSE + 0.2));
    p.box('lamp', 0.26, 0.14, 0.03, s * 0.9, 0.85, -(NOSE + 0.002));
    p.box('red', 0.16, 0.3, 0.03, s * 1.05, 1.0, -(TAIL - 0.002));
  }
  for (const [from, to] of DOORS) p.box('interior', 0.02, 2.05, to - from, -(HALF + 0.002), 1.55, -(from + to) / 2);
  p.box('cream', 0.07, 1.1, 0.05, 0, 2.05, -(NOSE - 0.05), 0.11);
  // The name band over the windscreen, left blank.
  p.box(trim, 2.3, 0.38, 0.03, 0, 2.8, -(NOSE - 0.14), 0.17);
  p.box('cream', 2.06, 0.24, 0.03, 0, 2.8, -(NOSE - 0.12), 0.17);
  for (const [f, face] of [[NOSE + 0.006, -1], [TAIL - 0.006, 1]] as const) {
    p.box(band, BUS.width - 0.08, 0.2, 0.012, 0, 1.33, -f);
    p.box(stripe, BUS.width - 0.08, 0.14, 0.012, 0, 1.14, -f);
    p.box(trim, BUS.width - 0.08, 0.07, 0.012, 0, 1.02, -f + face * 0.001);
  }
  p.box('dark', BUS.width - 0.1, 0.25, 0.08, 0, 0.66, -(NOSE - 0.035));
  p.box('dark', BUS.width - 0.1, 0.2, 0.08, 0, 0.66, -(TAIL + 0.035));
  p.box('glass', BUS.width - 0.5, 0.78, 0.02, 0, 2.05, -(TAIL - 0.004));
}

/** Both door leaves in one mesh. */
function doors(p: Parts): void {
  for (const [from, to] of DOORS) {
    const long = to - from;
    const z = -(from + to) / 2;
    p.box(LIVERY.bus.body, 0.03, 0.95, long, -(HALF + 0.022), 1.0, z);
    p.box('glass', 0.025, 1.02, long - 0.1, -(HALF + 0.022), 2.0, z);
    for (const f of [from + 0.04, (from + to) / 2, to - 0.04]) p.box('cream', 0.04, 2.0, 0.08, -(HALF + 0.024), 1.55, -f);
    for (const y of [0.57, 2.55]) p.box('cream', 0.04, 0.08, long, -(HALF + 0.024), y, z);
  }
}

export function makeBus(): PlayerVehicle {
  const seen = heavyOutside(BUS, body);
  const leaves = mesh('doors', doors);
  seen.model.add(leaves);
  const cab = heavyCab(BUS, {
    paint: LIVERY.bus.body,
    front: NOSE - BUS.eye.ahead - 0.08,
    sill: 0.82,
    header: -0.45,
    wheel: { ahead: 0.5, below: 0.43, radius: 0.24 },
    door: [DOORS[0]![0] - BUS.eye.ahead, DOORS[0]![1] - BUS.eye.ahead],
  });
  return {
    car: seen.model,
    cabin: cab.cabin,
    update(player: PlayerState): void {
      seen.update(player);
      const open = player.door === 'open';
      // Out a little, then back along the side.
      leaves.position.set(open ? -0.05 : 0, 0, open ? DOORS[1]![1] - DOORS[1]![0] : 0);
      cab.update(player);
    },
  };
}

export const busPart: VehiclePart = { make: makeBus, controls: (control) => createControlsView(control, { longLever: true }) };
