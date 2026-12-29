/** Falling streaks around the camera: one draw call, no new buffers while it rains. */
import { BufferAttribute, BufferGeometry, type Camera, LineBasicMaterial, LineSegments } from 'three';

const STREAKS = 260;
/** Half the width of the box of rain, and its height, metres. */
const REACH = 14;
const HEIGHT = 10;
const LENGTH = 0.55;
const SPEED = 11;

export function createRain() {
  const points = new Float32Array(STREAKS * 12);
  // A fixed spread, so that it needs no random numbers.
  for (let i = 0; i < STREAKS; i++) {
    const x = (((i * 0.6180339) % 1) * 2 - 1) * REACH;
    const z = (((i * 0.7548777) % 1) * 2 - 1) * REACH;
    const y = ((i * 0.5698403) % 1) * HEIGHT;
    points.set([x, y, z, x + 0.05, y + LENGTH, z], i * 12);
    points.set([x, y + HEIGHT, z, x + 0.05, y + HEIGHT + LENGTH, z], i * 12 + 6);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(points, 3));
  const mesh = new LineSegments(geometry, new LineBasicMaterial({ color: 0xe4eef2, transparent: true, opacity: 0.55, fog: false }));
  mesh.frustumCulled = false;
  let fallen = 0;

  return {
    mesh,
    update(camera: Camera, dt: number): void {
      fallen = (fallen + SPEED * dt) % HEIGHT;
      mesh.position.set(camera.position.x, camera.position.y - fallen - HEIGHT / 2, camera.position.z);
    },
  };
}
