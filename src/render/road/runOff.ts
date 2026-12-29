/**
 * The road past the last station of a path, straight and level, so it never
 * stops at a cut edge in front of the driver. It is picture only: no road data
 * reaches this far and nobody drives on it.
 */
import { BufferAttribute, BufferGeometry, Color, type Mesh } from 'three';
import { Parts } from '../kit.ts';
import { ROAD_COLOURS } from './roadMesh.ts';
import { distanceAt, lanePoint, pieceLength, sample } from '../../sim/road/lane.ts';
import type { Road } from '../../sim/types.ts';

const LENGTH = 160;
/** The grass beside it falls this far over this width, under the flat floor's colour. */
const SIDE = { width: 14, fall: 2.5 };

/** `atStart` is the end at `s = 0`; otherwise the far end. */
export function makeRunOff(road: Road, atStart: boolean): Mesh {
  const s = atStart ? 0 : pieceLength(road);
  const u = distanceAt(road, s);
  const { x, z, heading } = lanePoint(road, s, 0, false, { x: 0, z: 0, heading: 0 });
  const y = sample(road, road.y, u);
  const way = atStart ? -1 : 1;
  const left = sample(road, road.left, u);
  const right = sample(road, road.right, u);
  const at = (out: number, t: number, down = 0): number[] => [
    x + way * out * Math.sin(heading) + t * Math.cos(heading),
    y - down,
    z - way * out * Math.cos(heading) + t * Math.sin(heading),
  ];
  const parts = new Parts();
  /** A strip along the run off, seen from above, between two offsets right of centre. */
  const strip = (colour: number, t0: number, t1: number, down0 = 0, down1 = 0): void => {
    const [a, b, c, d] = [at(0, t0, down0), at(0, t1, down1), at(LENGTH, t1, down1), at(LENGTH, t0, down0)];
    const corners = way > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(corners.flat()), 3));
    const paint = new Color(colour);
    parts.add(g, 'grass', undefined, () => paint);
  };
  const grass = 0x86b84a;
  strip(ROAD_COLOURS.asphalt, -left, right);
  for (const t of [-left + 0.15, right - 0.27]) strip(ROAD_COLOURS.line, t, t + 0.12, -0.01, -0.01);
  strip(ROAD_COLOURS.shoulder, -left - 0.6, -left, 0.02);
  strip(ROAD_COLOURS.shoulder, right, right + 0.6, 0, 0.02);
  strip(grass, -left - SIDE.width, -left - 0.6, SIDE.fall, 0.02);
  strip(grass, right + 0.6, right + SIDE.width, 0.02, SIDE.fall);
  const mesh = parts.mesh('runOff');
  mesh.matrixAutoUpdate = false;
  return mesh;
}
