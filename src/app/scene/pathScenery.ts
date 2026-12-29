/** Puts the Kerala scenery beside every road piece of a path, in lengths the camera can cull. */
import { type Camera, Frustum, type Group, InstancedMesh, Matrix4, type Scene } from 'three';
import { leafMaterial } from '../../render/clay.ts';
import { crownOf, inTheWay } from '../../render/player/clearLens.ts';
import { MIRROR_LAYER } from '../../render/player/mirrors.ts';
import { makeRunOff } from '../../render/road/runOff.ts';
import { buildScenery, disposeScenery, type SceneryOptions } from '../../render/road/scenery.ts';
import { pieceLength } from '../../sim/road/lane.ts';
import { createPaving } from '../../sim/town/box.ts';
import type { Road } from '../../sim/types.ts';
import type { Sim } from '../../sim/world.ts';
import { dressRoad, dressTown, optionsFor } from './dressing.ts';
import type { Eye } from '../welcome.ts';
import { createWithin } from '../../render/road/within.ts';

const LENGTH = 120;

/** Set by hand, clear of the bend, so nothing hides what the lesson hides. */
const DRESSING: Record<string, Partial<SceneryOptions>> = {
  P01: {
    seed: 3,
    poles: 'right',
    houses: [
      { s: 30, side: 'left', kind: 'tiled', paint: 'plasterCream', back: 4 },
      { s: 52, side: 'right', kind: 'flat', paint: 'plasterBlue', back: 5 },
      { s: 96, side: 'left', kind: 'tiled', paint: 'plasterPink' },
    ],
    clear: [{ from: 66, to: 84, side: 'left' }],
  },
  'runin-P05': {
    seed: 5,
    poles: 'right',
    houses: [
      { s: 22, side: 'right', kind: 'tiled', paint: 'plasterPink', back: 4 },
      { s: 55, side: 'left', kind: 'flat', paint: 'plasterGreen', back: 6 },
    ],
  },
  P05: {
    seed: 14,
    poles: 'right',
    houses: [
      { s: 24, side: 'left', kind: 'flat', paint: 'plasterBlue', back: 5 },
      { s: 158, side: 'left', kind: 'tiled', back: 4 },
      { s: 204, side: 'right', kind: 'tiled', paint: 'plasterCream', back: 6 },
    ],
  },
};

/**
 * Far plants are thinned from the camera: small ones are left out past `SMALL` metres,
 * and of the others one in two stays past `HALF` and one in four past `QUARTER`.
 * Poles all stay. The near roadside is not touched.
 */
const SMALL = 40;
const HALF = 50;
const QUARTER = 80;

function kept(name: string, i: number, metres2: number): boolean {
  if (name === 'pole') return true;
  if (name === 'tuft' || name.startsWith('bush')) return metres2 < SMALL * SMALL;
  if (metres2 < HALF * HALF) return true;
  return i % (metres2 < QUARTER * QUARTER ? 2 : 4) === 0;
}

/** One mesh for each kind of plant over all the lengths, holding those the camera can see. */
function poolPlants(groups: Group[]) {
  const parts = groups.flatMap((group) => {
    const plants = group.children.slice(1) as InstancedMesh[];
    if (plants.length) group.remove(...plants);
    return plants.map((plant) => {
      const { geometry } = plant;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const matrix = new Matrix4();
      // One sphere for each plant, so that only those in the picture are drawn.
      const spheres = Array.from({ length: plant.count }, (_, i) => {
        plant.getMatrixAt(i, matrix);
        return geometry.boundingSphere!.clone().applyMatrix4(matrix);
      });
      const crowns = Array.from({ length: plant.count }, (_, i) => {
        plant.getMatrixAt(i, matrix);
        return crownOf(geometry, matrix);
      });
      return { group, plant, spheres, crowns, shown: new Uint8Array(plant.count).fill(1) };
    });
  });
  const kinds = new Map<string, typeof parts>();
  for (const part of parts) kinds.set(part.plant.name, [...(kinds.get(part.plant.name) ?? []), part]);
  const pools = [...kinds].map(([name, of]) => {
    const total = of.reduce((sum, part) => sum + part.plant.count, 0);
    // Full until the first `show`, so that warm-up draws it.
    const mesh = new InstancedMesh(of[0]!.plant.geometry, leafMaterial, total);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    let at = 0;
    for (const { plant } of of) {
      mesh.instanceMatrix.array.set(plant.instanceMatrix.array, at * 16);
      at += plant.count;
    }
    return { mesh, of };
  });
  const frustum = new Frustum();
  const view = new Matrix4();
  return {
    meshes: pools.map((pool) => pool.mesh),
    show(camera?: Camera, car?: Eye): void {
      if (camera) {
        camera.updateMatrixWorld();
        frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      }
      for (const { mesh, of } of pools) {
        let changed = false;
        for (const { group, plant, spheres, crowns, shown } of of) {
          for (let i = 0; i < spheres.length; i++) {
            const sphere = spheres[i]!;
            const now = group.visible &&
              (!camera || (frustum.intersectsSphere(sphere) && kept(plant.name, i, camera.position.distanceToSquared(sphere.center)))) &&
              !(camera && car && crowns[i] && inTheWay(crowns[i]!, camera.position, car)) ? 1 : 0;
            changed ||= now !== shown[i];
            shown[i] = now;
          }
        }
        if (!changed) continue;
        let at = 0;
        for (const { plant, shown } of of) {
          const from = plant.instanceMatrix.array;
          for (let i = 0; i < shown.length; i++) {
            if (!shown[i]) continue;
            for (let k = 0; k < 16; k++) mesh.instanceMatrix.array[at * 16 + k] = from[i * 16 + k]!;
            at++;
          }
        }
        mesh.count = at;
        mesh.visible = at > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose(): void {
      for (const { mesh } of pools) mesh.dispose();
    },
  };
}

/** A road that lies exactly on another, as a way out back down the way in, has its roadside once. */
const sameGround = (a: Road, b: Road): boolean =>
  a.length === b.length && [0, a.x.length - 1].every((i) => a.x[i] === b.x[i] && a.z[i] === b.z[i]);

export function addPathScenery(scene: Scene, run: Sim) {
  const { path, world, pass } = run;
  const groups: Group[] = [];
  const dressed: ReturnType<typeof dressRoad>[] = [];
  const { arms } = createPaving(path);
  // Turns have no roadside of their own; the arms off the path do.
  const beside = [
    ...path.pieces.map(({ road, rev }, at) => ({ road, rev, at })).filter(({ road }) => !road.turn),
    ...arms.filter((arm) => !path.pieces.some((p) => p.road.id === arm.id)).map((road) => ({ road, rev: false, at: -1 })),
  ];
  for (const { road, rev, at } of beside.filter((b, i) => !beside.slice(0, i).some((a) => sameGround(a.road, b.road)))) {
    const next = at < 0 ? [] : [path.pieces[at - 1], path.pieces[at + 1]].flatMap((p) => (p ? [p.road] : []));
    const props = world.level.props.filter((p) => p.piece === road.id && (!p.passes || p.passes.includes(pass.id)));
    const options: SceneryOptions = {
      seed: 1,
      ...DRESSING[road.id],
      ...optionsFor(run, road),
      made: run.pass.yard?.piece === road.id ? run.pass.yard : undefined,
      bay: pass.ground?.shape === 'garage' && pass.ground.piece === road.id ? pass.ground.s : undefined,
      // Ground and plants give way to every road of a junction.
      joined: arms.includes(road) ? [...next, ...arms.filter((a) => a !== road)] : next,
      blockers: (world.level.blockers ?? []).filter((b) => b.piece === road.id),
      props,
      rev,
    };
    const length = pieceLength(road);
    const count = Math.ceil(length / LENGTH);
    for (let i = 0; i < count; i++) {
      const group = buildScenery(road, (length * i) / count, (length * (i + 1)) / count, options);
      // Mirrors show the ground, banks and houses; the plants would cost too many draws there.
      group.children[0]!.layers.enable(MIRROR_LAYER);
      scene.add(group);
      groups.push(group);
    }
    const extra = dressRoad(run, road);
    scene.add(extra.group);
    dressed.push(extra);
  }
  // A ground ridden round and round has no end to hide.
  const ends = run.course || run.ground ? [] : [makeRunOff(path.pieces[0]!.road, !path.pieces[0]!.rev), makeRunOff(path.pieces.at(-1)!.road, !!path.pieces.at(-1)!.rev)];
  if (ends.length) scene.add(...ends);
  const town = dressTown(run, beside.map((b) => b.road));
  scene.add(town);
  // Landmarks come one by one, so that the near ones of a long road stay.
  const standing = dressed.flatMap((extra) => extra.group.children.flatMap((c) => (c.name === 'landmarks' ? c.children : [c])));
  const near = createWithin([...groups, ...standing]);
  // After the line above, which measures each length with its plants.
  const plants = poolPlants(groups);
  scene.add(...plants.meshes);
  return {
    step(seconds: number, eye: Eye, camera?: Camera): void {
      near(eye.x, eye.z);
      plants.show(camera, eye);
      for (const extra of dressed) extra.step?.(seconds, eye);
    },
    // The scene's own walk frees the geometry of the dressing.
    dispose(): void {
      groups.forEach(disposeScenery);
      plants.dispose();
      for (const end of ends) {
        end.geometry.dispose();
        end.removeFromParent();
      }
      for (const extra of dressed) extra.group.removeFromParent();
      town.removeFromParent();
    },
  };
}
