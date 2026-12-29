/** Flat pieces laid on the road and moved every frame, all in one mesh: one draw call. */
import { BufferAttribute, BufferGeometry, type Material, Mesh, PlaneGeometry } from 'three';

export function createQuads(most: number, width: number, length: number, material: Material) {
  const one = new PlaneGeometry(width, length).rotateX(-Math.PI / 2);
  const corners = one.getAttribute('position');
  const index = [...one.index!.array];
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(most * corners.count * 3), 3);
  geometry.setAttribute('position', position);
  geometry.setIndex(Array.from({ length: most }, (_, i) => index.map((v) => v + i * corners.count)).flat());
  const mesh = new Mesh(geometry, material);
  // It moves with the car, so it is never far out of the picture.
  mesh.frustumCulled = false;
  mesh.visible = false;
  let count = 0;
  return {
    mesh,
    clear(): void {
      count = 0;
      mesh.visible = false;
      geometry.setDrawRange(0, 0);
    },
    /** `turn` is radians about the upright axis. */
    add(x: number, y: number, z: number, turn: number): void {
      const cos = Math.cos(turn), sin = Math.sin(turn);
      for (let k = 0; k < corners.count; k++) {
        const u = corners.getX(k), v = corners.getZ(k);
        position.setXYZ(count * corners.count + k, x + u * cos + v * sin, y, z - u * sin + v * cos);
      }
      count++;
      mesh.visible = true;
      geometry.setDrawRange(0, count * index.length);
      position.needsUpdate = true;
    },
  };
}
