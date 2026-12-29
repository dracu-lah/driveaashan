/** Makes one mesh of models that only stand: one draw call for each material among them. */
import { type BufferGeometry, type InstancedMesh, type Material, Mesh, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** `models` must be placed. Instanced meshes are kept as they are; layers are kept too. */
export function standStill(models: Object3D[]): Object3D[] {
  const kept: Object3D[] = [];
  const pieces = new Map<Material, { layers: number; list: BufferGeometry[] }>();
  for (const model of models) {
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      if ((mesh as InstancedMesh).isInstancedMesh) {
        kept.push(mesh);
        mesh.matrix.copy(mesh.matrixWorld);
        mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
        return;
      }
      const material = mesh.material as Material;
      let same = pieces.get(material);
      if (!same) pieces.set(material, (same = { layers: 0, list: [] }));
      same.layers |= mesh.layers.mask;
      same.list.push(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
    });
  }
  const made = [...pieces].map(([material, { layers, list }]) => {
    const one = new Mesh(mergeGeometries(list), material);
    one.layers.mask = layers;
    for (const piece of list) piece.dispose();
    return one;
  });
  return [...made, ...kept];
}
