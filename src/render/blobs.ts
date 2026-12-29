/** Soft shadows under vehicles and people: one instanced disc, 1 draw call. */
import { Box3, BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, type Object3D, RingGeometry, Vector3 } from 'three';

const DARK = 0.55;
/** Out to this share of the radius the shade stays nearly as dark, so that it shows past the body. */
const CORE = { at: 0.72, dark: 0.45 };
const LIFT = 0.03;

function disc(): RingGeometry {
  // Rings from the middle out; the rim stays clear.
  const g = new RingGeometry(0, 1, 16, 2);
  g.rotateX(-Math.PI / 2);
  const position = g.getAttribute('position');
  const colours = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const out = Math.hypot(position.getX(i), position.getZ(i));
    if (out < 0.25) colours[i * 4 + 3] = DARK;
    else if (out < 0.75) {
      position.setXYZ(i, (position.getX(i) / out) * CORE.at, 0, (position.getZ(i) / out) * CORE.at);
      colours[i * 4 + 3] = CORE.dark;
    }
  }
  g.setAttribute('color', new BufferAttribute(colours, 4));
  return g;
}

/** `models` must still stand unturned at the origin: their sizes are read here. */
export function createBlobs(models: Object3D[]) {
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new InstancedMesh(disc(), material, models.length);
  mesh.name = 'blobs';
  mesh.frustumCulled = false;
  const shapes = models.map((model) => {
    const box = new Box3().setFromObject(model);
    const size = box.getSize(new Vector3());
    const middle = box.getCenter(new Vector3()).setY(LIFT);
    return { middle, scale: new Vector3(size.x * 0.65, 1, size.z * 0.6) };
  });
  const matrix = new Matrix4();
  const position = new Vector3();
  const scale = new Vector3();

  /** `shown` from 0 to 1 grows the shadow in with its owner. */
  function update(i: number, model: Object3D, shown: number): void {
    const shape = shapes[i]!;
    position.copy(shape.middle).applyQuaternion(model.quaternion).add(model.position);
    matrix.compose(position, model.quaternion, scale.copy(shape.scale).multiplyScalar(shown));
    mesh.setMatrixAt(i, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, update };
}
