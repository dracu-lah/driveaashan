/**
 * The player's small goods carrier: a narrow cab with a short sloped nose and an
 * open deck with a frame behind the cab. Crates show the load.
 */
import type { PlayerState } from '../../sim/types.ts';
import { VEHICLES } from '../../sim/vehicle/index.ts';
import { arch, soft } from '../traffic/cars.ts';
import type { Parts, Point } from '../kit.ts';
import { LIVERY } from '../palette.ts';
import { heavyOutside, mesh } from './heavyBody.ts';
import { heavyCab } from './heavyCab.ts';
import type { PlayerVehicle, VehiclePart } from './index.ts';
import { loadShare, showLoad } from './load.ts';

const CARRIER = VEHICLES.goodsCarrier;
const NOSE = CARRIER.wheelbase + CARRIER.frontOverhang;
const TAIL = -CARRIER.rearOverhang;
const HALF = CARRIER.width / 2;
const CAB = NOSE - 1.35;
const BED = CAB - 0.06;

function body(p: Parts): void {
  const { body: paint, top } = LIVERY.carrier;
  const h = CARRIER.height;
  p.box('dark', 0.7, 0.14, CARRIER.length - 0.3, 0, 0.42, -(NOSE + TAIL) / 2);
  const cab: Point[] = [[CAB, 0.45], ...arch(CARRIER.wheelbase, 0.33, 0.3), [NOSE, 0.34], [NOSE, 0.86], [NOSE - 0.12, 1.02], [NOSE - 0.4, h - 0.17], [CAB, h - 0.17]];
  p.side(paint, soft(cab, 0.08, [cab.length - 3, cab.length - 4]), CARRIER.width);
  p.side(top, [[CAB, h - 0.17], [NOSE - 0.4, h - 0.17], [NOSE - 0.52, h], [CAB + 0.05, h]], CARRIER.width - 0.04);
  p.box('glass', CARRIER.width - 0.18, 0.58, 0.02, 0, 1.35, -(NOSE - 0.25), 0.39);
  for (const s of [-1, 1]) {
    p.side('glass', [[CAB + 0.42, 1.08], [NOSE - 0.24, 1.08], [NOSE - 0.47, 1.58], [CAB + 0.42, 1.58]], 0.02, s * HALF);
    p.box('dark', 0.015, 0.035, 0.14, s * (HALF + 0.004), 0.96, -(CAB + 0.55));
    p.bar('dark', [s * (HALF - 0.01), 1.1, -(NOSE - 0.2)], [s * (HALF + 0.11), 1.2, -(NOSE - 0.14)], 0.025);
    p.box('dark', 0.05, 0.22, 0.12, s * (HALF + 0.12), 1.26, -(NOSE - 0.14));
    p.box('lamp', 0.22, 0.09, 0.03, s * 0.5, 0.7, -(NOSE + 0.002));
    p.box('red', 0.07, 0.18, 0.03, s * (HALF - 0.07), 0.7, -(TAIL - 0.01));
    p.box(paint, 0.05, 0.34, BED - TAIL, s * (HALF - 0.025), 0.82, -(BED + TAIL) / 2);
    p.box(top, 0.056, 0.05, BED - TAIL, s * (HALF - 0.025), 0.9, -(BED + TAIL) / 2);
    p.bar('silver', [s * (HALF - 0.06), 0.98, -(BED - 0.05)], [s * (HALF - 0.06), h - 0.03, -(BED - 0.05)], 0.05);
  }
  p.bar('silver', [-(HALF - 0.06), h - 0.04, -(BED - 0.05)], [HALF - 0.06, h - 0.04, -(BED - 0.05)], 0.05);
  p.box('brown', CARRIER.width, 0.07, BED - TAIL, 0, 0.62, -(BED + TAIL) / 2);
  for (const f of [BED - 0.02, TAIL + 0.02]) p.box(paint, CARRIER.width - 0.06, 0.34, 0.04, 0, 0.82, -f);
  p.box('dark', 0.6, 0.13, 0.02, 0, 0.62, -(NOSE + 0.006));
  p.box('dark', CARRIER.width - 0.06, 0.12, 0.05, 0, 0.4, -(NOSE - 0.02));
}

function crates(p: Parts): void {
  const rows = 4;
  const deep = (BED - TAIL - 0.14) / rows;
  for (let row = 0; row < rows; row++) {
    const f = BED - 0.07 - deep * (row + 0.5);
    for (let layer = 0; layer < 2; layer++) {
      for (const s of [-1, 1]) {
        const odd = (row + layer + (s > 0 ? 1 : 0)) % 2;
        p.box(odd ? 'straw' : 'wood', 0.66, 0.42, deep - 0.04, s * 0.345, 0.87 + layer * 0.43, -f);
      }
    }
  }
}

export function makeGoodsCarrier(): PlayerVehicle {
  const seen = heavyOutside(CARRIER, body);
  const load = mesh('load', crates);
  seen.model.add(load);
  const cab = heavyCab(CARRIER, {
    paint: LIVERY.carrier.body,
    front: NOSE - CARRIER.eye.ahead - 0.08,
    sill: 0.38,
    header: -0.34,
    mirrorBelow: 0.3,
    wheel: { ahead: 0.38, below: 0.39, radius: 0.18 },
  });
  return {
    car: seen.model,
    cabin: cab.cabin,
    update(player: PlayerState): void {
      seen.update(player);
      showLoad(load, loadShare(CARRIER, player.load));
      cab.update(player);
    },
  };
}

export const goodsCarrierPart: VehiclePart = { make: makeGoodsCarrier };
