/** How much of a load mesh is drawn. Its triangles are in the order it fills. */
import type { Mesh } from 'three';
import type { Vehicle } from '../../sim/types.ts';

/** 0 empty, 1 the heaviest load of the vehicle. `load` is `PlayerState.load`. */
export function loadShare(vehicle: Vehicle, load: number): number {
  const carried = vehicle.loads?.[load]?.mass ?? 0;
  return carried ? carried / vehicle.loads!.at(-1)!.mass : 0;
}

export function showLoad(mesh: Mesh, share: number): void {
  mesh.visible = share > 0;
  const corners = mesh.geometry.index!.count;
  mesh.geometry.drawRange.count = Math.round((corners * share) / 3) * 3;
}
