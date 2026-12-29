/**
 * The player's two-axle lorry: the family of the lorry in traffic, at the size
 * in the data. The sacks on its open body show empty, half and full.
 */
import type { PlayerState } from '../../sim/types.ts';
import { VEHICLES } from '../../sim/vehicle/index.ts';
import { arch, flower, headBoard, soft } from '../traffic/cars.ts';
import { createControlsView } from '../player/controlsView.ts';
import type { Parts, Point } from '../kit.ts';
import { LIVERY } from '../palette.ts';
import { heavyOutside, mesh } from './heavyBody.ts';
import { heavyCab } from './heavyCab.ts';
import type { PlayerVehicle, VehiclePart } from './index.ts';
import { loadShare, showLoad } from './load.ts';

const LORRY = VEHICLES.lorry;
const NOSE = LORRY.wheelbase + LORRY.frontOverhang;
const TAIL = -LORRY.rearOverhang;
const HALF = LORRY.width / 2;
/** Back of the cab and front of the load body. */
const CAB = NOSE - 1.9;
const BED = CAB - 0.12;

function body(p: Parts): void {
  const { body: paint, plank, band, frame, heart, flower: cream } = LIVERY.lorry;
  const wb = LORRY.wheelbase;
  p.box('dark', 1.1, 0.26, LORRY.length - 0.4, 0, 0.84, -(NOSE + TAIL) / 2);
  const cab: Point[] = [[CAB, 0.95], ...arch(wb, 0.62, 0.48), [NOSE, 0.6], [NOSE, 1.95], [NOSE - 0.12, 2.7], [NOSE - 0.34, 2.82], [CAB, 2.82]];
  p.side(paint, soft(cab, 0.14, [cab.length - 2, cab.length - 3]), LORRY.width - 0.1);
  p.box('glass', LORRY.width - 0.35, 0.56, 0.03, 0, 2.23, -(NOSE - 0.045), 0.16);
  p.box(paint, 0.08, 0.6, 0.04, 0, 2.23, -(NOSE - 0.02), 0.16);
  headBoard(p, NOSE - 0.16, 2.48, LORRY.width - 0.14);
  p.box(cream, LORRY.width - 0.12, 0.13, 0.02, 0, 1.76, -(NOSE + 0.008));
  p.box(heart, LORRY.width - 0.12, 0.09, 0.02, 0, 1.63, -(NOSE + 0.008));
  p.box('dark', 0.9, 0.36, 0.02, 0, 1.2, -(NOSE + 0.008));
  p.box('dark', LORRY.width - 0.05, 0.28, 0.12, 0, 0.72, -(NOSE - 0.06));

  const long = BED - TAIL;
  const mid = -(TAIL + BED) / 2;
  p.box(plank, LORRY.width, 0.14, long, 0, 1.12, mid);
  for (const s of [-1, 1]) {
    p.box(plank, 0.08, 0.42, long, s * (HALF - 0.04), 1.4, mid);
    p.box(band, 0.085, 0.09, long, s * (HALF - 0.04), 1.63, mid);
    p.box(plank, 0.07, 0.12, long, s * (HALF - 0.04), 2.12, mid);
    for (const f of [TAIL + 0.06, TAIL + long / 3, BED - long / 3, BED - 0.06]) p.box('dark', 0.09, 1.02, 0.09, s * (HALF - 0.045), 1.68, -f);
    p.box('glass', 0.02, 0.56, 0.72, s * (HALF - 0.045), 2.2, -(NOSE - 0.75));
    p.bar('dark', [s * (HALF - 0.05), 2.45, -(NOSE - 0.2)], [s * (HALF + 0.14), 2.3, -(NOSE + 0.1)], 0.04);
    p.box('dark', 0.09, 0.42, 0.16, s * (HALF + 0.14), 2.1, -(NOSE + 0.1));
    p.box('lamp', 0.22, 0.14, 0.03, s * 0.82, 0.92, -(NOSE + 0.002));
    p.box('red', 0.22, 0.14, 0.03, s * 0.9, 0.92, -(TAIL - 0.02));
    p.box('tyre', 0.5, 0.42, 0.03, s * 0.9, 0.62, 0.72);
  }
  p.box(plank, LORRY.width - 0.1, 1.15, 0.08, 0, 1.74, -(BED - 0.04));
  p.box(plank, LORRY.width - 0.02, 0.62, 0.07, 0, 1.5, -(TAIL + 0.04));
  // The tailboard: a painted panel with three flowers, as on the lorry in traffic.
  p.box(frame, LORRY.width - 0.3, 0.52, 0.02, 0, 1.5, -(TAIL - 0.006));
  p.box(band, LORRY.width - 0.46, 0.38, 0.02, 0, 1.5, -(TAIL - 0.012));
  for (const f of [-0.62, 0, 0.62]) flower(p, f, 1.5, -(TAIL - 0.03), f ? 0.2 : 0.26);
}

/** Sacks in columns from the front of the body back, so that part of the mesh is part of the load. */
function sacks(p: Parts): void {
  const columns = 8;
  const deep = (BED - TAIL - 0.3) / columns;
  for (let c = 0; c < columns; c++) {
    const f = BED - 0.15 - deep * (c + 0.5);
    for (let layer = 0; layer < 3; layer++) {
      for (const s of [-1, 1]) {
        const odd = (c + layer + (s > 0 ? 1 : 0)) % 2;
        p.box(odd ? 'straw' : 'dog', 1.1 - layer * 0.1, 0.46, deep - 0.05, s * (0.56 - layer * 0.04), 1.42 + layer * 0.47, -f, 0, odd ? 0.04 : -0.04);
      }
    }
  }
}

export function makeLorry(): PlayerVehicle {
  const seen = heavyOutside(LORRY, body);
  const load = mesh('load', sacks);
  seen.model.add(load);
  const cab = heavyCab(LORRY, {
    paint: LIVERY.lorry.body,
    front: NOSE - LORRY.eye.ahead - 0.03,
    sill: 0.38,
    header: -0.36,
    wheel: { ahead: 0.38, below: 0.38, radius: 0.21 },
  });
  return {
    car: seen.model,
    cabin: cab.cabin,
    update(player: PlayerState): void {
      seen.update(player);
      showLoad(load, loadShare(LORRY, player.load));
      cab.update(player);
    },
  };
}

export const lorryPart: VehiclePart = { make: makeLorry, controls: (control) => createControlsView(control, { longLever: true }) };
