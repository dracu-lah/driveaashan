/**
 * A road user that comes into view fades in instead of popping. One that goes
 * out of view goes at once, as the simulation says.
 */
import { type Material, type Mesh, MeshLambertMaterial, type Object3D } from 'three';

const FADE_SECONDS = 0.4;

export function createFade(model: Object3D) {
  const meshes: Mesh[] = [];
  model.traverse((o) => {
    if ((o as Mesh).isMesh) meshes.push(o as Mesh);
  });
  const own = meshes.map((m) => m.material as Material);
  // Made now, so that warm-up can compile it; every one of them is the same program.
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true });
  let shown = -1;
  let fading = false;

  /** Sets the model's look for this frame and gives back how much of it shows. */
  function update(visible: boolean, dt: number): number {
    // The first picture of a scene shows what is there already.
    if (shown < 0) shown = visible ? 1 : 0;
    else shown = visible ? Math.min(1, shown + dt / FADE_SECONDS) : 0;
    model.visible = visible;
    const now = shown > 0 && shown < 1;
    if (now !== fading) {
      fading = now;
      for (let i = 0; i < meshes.length; i++) meshes[i]!.material = now ? material : own[i]!;
    }
    material.opacity = shown;
    return shown;
  }

  return { update, material, mesh: meshes[0]! };
}
