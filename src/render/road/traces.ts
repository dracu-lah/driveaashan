/**
 * Lines on the road behind a long vehicle: where the rear tyres went (solid)
 * and where the rear corners of the body swung (dashed). One mesh of fixed size;
 * the oldest piece is written over. Call `update` after each step, add `mesh` to
 * the scene, and `clear` on a restart.
 */
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicMaterial } from 'three';
import type { PlayerState, Vehicle } from '../../sim/types.ts';
import { tyresOf } from '../../sim/vehicle/shape.ts';

const TRACE_COLOURS = { tyre: 0x7fc4ff, tail: 0xfffaea } as const;
/** Pieces of each line that are kept, and the travel that makes one. */
const PIECES = 160;
const STEP = 0.25;
/** A jump this long is a restart, not driving. */
const JUMP = 3;
const WIDE = 0.11;
const LIFT = 0.05;

export function createTraces(vehicle: Vehicle) {
  const rear = tyresOf(vehicle)[1]![0] - vehicle.tyreWidth / 2;
  const tail = vehicle.width / 2 - vehicle.corner / 2;
  /** Right and ahead of the reference point. */
  const marks = [[-rear, 0], [rear, 0], [-tail, -vehicle.rearOverhang], [tail, -vehicle.rearOverhang]] as const;
  const positions = new Float32Array(marks.length * PIECES * 4 * 3);
  const colours = new Float32Array(positions.length);
  const index = new Uint16Array(marks.length * PIECES * 6);
  const colour = new Color();
  for (let line = 0; line < marks.length; line++) {
    colour.set(line < 2 ? TRACE_COLOURS.tyre : TRACE_COLOURS.tail);
    for (let piece = 0; piece < PIECES; piece++) {
      const quad = line * PIECES + piece;
      for (let v = 0; v < 4; v++) colour.toArray(colours, (quad * 4 + v) * 3);
      index.set([0, 1, 2, 2, 1, 3].map((v) => quad * 4 + v), quad * 6);
    }
  }
  const geometry = new BufferGeometry();
  const at = new BufferAttribute(positions, 3);
  geometry.setAttribute('position', at);
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  // Vertex colours and no fog, as the sky, so that no new shader is made.
  const material = new MeshBasicMaterial({ vertexColors: true, fog: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'traces';
  mesh.frustumCulled = false;

  const last = new Float64Array(marks.length * 2);
  let next = 0;
  let count = 0;
  let fromX = Number.NaN;
  let fromZ = 0;

  function clear(): void {
    positions.fill(0);
    at.needsUpdate = true;
    next = count = 0;
    fromX = Number.NaN;
  }

  function update(player: PlayerState): void {
    const moved = Math.hypot(player.x - fromX, player.z - fromZ);
    if (moved < STEP) return;
    const draw = moved < JUMP;
    fromX = player.x;
    fromZ = player.z;
    const sin = Math.sin(player.heading);
    const cos = Math.cos(player.heading);
    // The tail is dashed: two pieces drawn, one left out.
    const gap = count++ % 3 === 2;
    for (let line = 0; line < marks.length; line++) {
      const [right, ahead] = marks[line]!;
      const x = player.x + right * cos + ahead * sin;
      const z = player.z + right * sin - ahead * cos;
      const px = last[line * 2]!;
      const pz = last[line * 2 + 1]!;
      last[line * 2] = x;
      last[line * 2 + 1] = z;
      const start = (line * PIECES + next) * 12;
      const long = Math.hypot(x - px, z - pz);
      if (!draw || long === 0 || (line >= 2 && gap)) {
        positions.fill(0, start, start + 12);
        continue;
      }
      const sx = ((pz - z) / long) * (WIDE / 2);
      const sz = ((x - px) / long) * (WIDE / 2);
      const y = player.y + LIFT;
      corner(start, px - sx, y, pz - sz);
      corner(start + 3, px + sx, y, pz + sz);
      corner(start + 6, x - sx, y, z - sz);
      corner(start + 9, x + sx, y, z + sz);
    }
    next = (next + 1) % PIECES;
    at.needsUpdate = true;
  }

  function corner(i: number, x: number, y: number, z: number): void {
    positions[i] = x;
    positions[i + 1] = y;
    positions[i + 2] = z;
  }

  return { mesh, update, clear };
}
