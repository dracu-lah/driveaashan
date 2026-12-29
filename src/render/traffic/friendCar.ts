/**
 * The way a friend took, as thin lines on the ground:
 * outlines of their car and the lines their wheels made. Flat, unlit and in a
 * colour no real thing has, so nobody takes it for a car. One mesh of fixed
 * size: one draw. It is drawn only, so nothing can touch it.
 */
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicMaterial } from 'three';
import { placeFootprint } from '../../sim/contact.ts';
import type { Point2, Vehicle } from '../../sim/types.ts';
import { footprintOf, tyresOf } from '../../sim/vehicle/shape.ts';

const FRIEND_COLOUR = 0xc04bd6;
const WIDE = 0.07;
const LIFT = 0.06;
/** Line pieces that fit: every outline and wheel line of the longest still picture. */
const PIECES = 420;

export interface GroundPose {
  x: number;
  z: number;
  heading: number;
}

/** Height of the road under a point: it falls away to the sides. */
type GroundHeight = (x: number, z: number) => number;

export function createFriendCar(vehicle: Vehicle) {
  const outline = footprintOf(vehicle);
  const tyres = tyresOf(vehicle).map(([right, ahead]) => [right - Math.sign(right) * (vehicle.tyreWidth / 2), ahead] as const);
  const positions = new Float32Array(PIECES * 4 * 3);
  const colours = new Float32Array(positions.length);
  const colour = new Color(FRIEND_COLOUR);
  const index = new Uint16Array(PIECES * 6);
  for (let v = 0; v < PIECES * 4; v++) colour.toArray(colours, v * 3);
  for (let quad = 0; quad < PIECES; quad++) index.set([0, 1, 2, 2, 1, 3].map((v) => quad * 4 + v), quad * 6);
  const geometry = new BufferGeometry();
  const at = new BufferAttribute(positions, 3);
  geometry.setAttribute('position', at);
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.setDrawRange(0, 0);
  // Vertex colours and no fog, as the traces, so that no new shader is made.
  const material = new MeshBasicMaterial({ vertexColors: true, fog: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'friendCar';
  mesh.frustumCulled = false;
  let count = 0;
  let height: GroundHeight = () => 0;

  function piece(a: Point2, b: Point2): void {
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    if (long === 0 || count === PIECES) return;
    const sx = ((a.z - b.z) / long) * (WIDE / 2);
    const sz = ((b.x - a.x) / long) * (WIDE / 2);
    const corners = [[a.x - sx, a.z - sz], [a.x + sx, a.z + sz], [b.x - sx, b.z - sz], [b.x + sx, b.z + sz]] as const;
    corners.forEach(([x, z], i) => positions.set([x, height(x, z) + LIFT, z], count * 12 + i * 3));
    count++;
  }

  const place = (points: readonly (readonly [number, number])[], { x, z, heading }: GroundPose): Point2[] =>
    placeFootprint(points as [number, number][], x, z, heading, points.map(() => ({ x: 0, z: 0 })));

  return {
    mesh,
    /** `cars` are drawn as outlines, `along` as the lines of the four wheels. */
    draw(cars: GroundPose[], along: GroundPose[], ground: GroundHeight): void {
      count = 0;
      height = ground;
      for (const car of cars) {
        const corners = place(outline, car);
        corners.forEach((corner, i) => piece(corners[(i + corners.length - 1) % corners.length]!, corner));
      }
      let before: Point2[] | undefined;
      for (const pose of along) {
        const wheels = place(tyres, pose);
        if (before) wheels.forEach((wheel, i) => piece(before![i]!, wheel));
        before = wheels;
      }
      geometry.setDrawRange(0, count * 6);
      at.needsUpdate = true;
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
}
