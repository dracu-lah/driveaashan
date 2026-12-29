/**
 * The tiled bus stop: a sloping tiled roof on painted steel posts, so it is not
 * taken for the flat concrete shelter at the transformer.
 * Origin: the middle of the front of the floor, front towards +z.
 */
import { type Parts } from '../kit.ts';
import { Sheet } from '../road/terrain.ts';

export function buildBusStop(p: Parts): void {
  const width = 7;
  p.box('concrete', width + 0.4, 0.3, 2.9, 0, 0.1, -1.35);
  p.box('plasterGreen', width, 1.5, 0.2, 0, 0.9, -2.6);
  p.box('green', width + 0.02, 0.18, 0.24, 0, 1.68, -2.6);
  for (const x of [-width / 2 + 0.1, width / 2 - 0.1]) p.box('plasterGreen', 0.2, 1.5, 1.4, x, 0.9, -1.95);
  p.box('wood', width - 0.8, 0.1, 0.5, 0, 0.72, -2.2);
  for (const x of [-2.6, 0, 2.6]) p.box('blue', 0.1, 0.45, 0.4, x, 0.47, -2.2);
  for (const x of [-width / 2 + 0.2, -1.2, 1.2, width / 2 - 0.2]) {
    p.box('blue', 0.14, 2.6, 0.14, x, 1.5, -0.2);
    p.box('blue', 0.12, 3.1, 0.12, x, 1.75, -2.55);
    p.bar('blue', [x, 2.72, 0.3], [x, 3.55, -2.9], 0.1);
  }
  const sheet = new Sheet();
  const at = (k: number): [y: number, z: number] => [2.72 + k * 0.24, 0.5 - k * 0.9];
  const half = width / 2 + 0.4;
  for (let k = 0; k < 4; k++) {
    const [ya, za] = at(k), [yb, zb] = at(k + 1);
    sheet.quad(k % 2 ? 'roofTileDeep' : 'roofTile', [-half, ya, za], [half, ya, za], [half, yb + 0.05, zb], [-half, yb + 0.05, zb], [0, 1, 0.3]);
    sheet.quad('wood', [-half, ya - 0.06, za], [half, ya - 0.06, za], [half, yb - 0.01, zb], [-half, yb - 0.01, zb], [0, -1, 0]);
  }
  sheet.addTo(p);
  p.box('wood', half * 2, 0.16, 0.08, 0, 2.68, 0.52);
}
