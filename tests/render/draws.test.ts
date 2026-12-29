/**
 * Every level's picture stays inside the drawing limits.
 * The game's own stage draws into a stand-in renderer that counts, as three does, the
 * meshes that are shown and inside the camera. The car is put every 10 m along each
 * pass at 640x360, in the tilted and driver views. No graphics context is needed.
 *
 * `ONLY=bus.7,auto.6 WHO=1 npx vitest run tests/render/draws` lists the worst picture.
 */
import { readdirSync } from 'node:fs';
import { type Camera, DoubleSide, Frustum, type InstancedMesh, type Mesh, type Object3D, type Scene } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createStage } from '../../src/app/scene/stage.ts';
import type { MirrorId } from '../../src/render/player/mirrors.ts';
import type { Level, PieceId, Road } from '../../src/sim/types.ts';
import { createSim } from '../../src/sim/world.ts';
import { config, loadLevel } from '../drive/scene.ts';
import { lights } from '../sim/town/scene.ts';

const LIMITS = { draws: 60, triangles: 60_000, mirror: 25 };
const SIZE = { width: 640, height: 360 };

interface Draw {
  name: string;
  material: string;
  triangles: number;
}

const picture = vi.hoisted(() => ({ main: [] as Draw[] }));

vi.mock('three', async (original) => {
  const three = await original<typeof import('three')>();
  const frustum = new three.Frustum();
  const view = new three.Matrix4();
  class Counter {
    info = { render: { calls: 0, triangles: 0 }, programs: [], memory: { geometries: 0 } };
    debug = {};
    autoClear = true;
    private target: unknown = null;
    setPixelRatio() {}
    setSize() {}
    setViewport() {}
    setScissor() {}
    setScissorTest() {}
    clearDepth() {}
    clear() {}
    setClearColor() {}
    getClearColor() {}
    getClearAlpha() {
      return 1;
    }
    compile() {}
    setRenderTarget(target: unknown) {
      this.target = target;
    }
    render(scene: Scene, camera: Camera) {
      if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
      if (camera.parent === null && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const found: Draw[] = [];
      count(found, frustum, scene, camera, scene);
      this.info.render.calls = found.length;
      this.info.render.triangles = found.reduce((sum, d) => sum + d.triangles, 0);
      // Mirror plates laid over the picture are seen flat, not in perspective.
      if (camera.type === 'PerspectiveCamera' && !this.target) picture.main = found;
    }
  }
  return { ...three, WebGLRenderer: Counter };
});

function count(found: Draw[], frustum: Frustum, scene: Scene, camera: Camera, object: Object3D): void {
  if (!object.visible) return;
  const mesh = object as Mesh;
  if (mesh.isMesh && object.layers.test(camera.layers) && (!object.frustumCulled || frustum.intersectsObject(object))) {
    const { geometry } = mesh;
    const instances = (mesh as InstancedMesh).isInstancedMesh ? (mesh as InstancedMesh).count : 1;
    const corners = geometry.index?.count ?? geometry.getAttribute('position').count;
    for (const material of [mesh.material].flat()) {
      if (!material.visible || !instances) continue;
      const names: string[] = [];
      for (let o: Object3D | null = object; o && o !== scene; o = o.parent) names.unshift(o.name || o.type);
      const draw = {
        name: names.join('/'),
        material: `${material.type.replace(/Mesh|Material/g, '')}${material.transparent ? ' see-through' : ''}${instances > 1 ? ' instanced' : ''} ${material.uuid.slice(0, 4)}`,
        triangles: (Math.min(corners, geometry.drawRange.count) / 3) * instances,
      };
      // A see-through material seen from both sides is drawn once for each.
      found.push(draw);
      if (material.transparent && material.side === DoubleSide && !material.forceSinglePass) found.push(draw);
    }
  }
  for (const child of object.children) count(found, frustum, scene, camera, child);
}

/** A canvas and page that take every call and do nothing. */
function fakeCanvas() {
  const context: unknown = new Proxy({}, { get: (_, key) => (key === 'canvas' ? undefined : () => context), set: () => true });
  return {
    ...SIZE,
    clientWidth: SIZE.width,
    clientHeight: SIZE.height,
    dataset: {} as Record<string, string>,
    className: '',
    hidden: false,
    addEventListener() {},
    after() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, ...SIZE }),
    getContext: () => context,
  };
}

/** The mirrors take their turns by the clock. Stepped by hand, the worst picture does not hang on how busy the machine is. */
let clock = 0;

beforeAll(() => {
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('window', { devicePixelRatio: 1 });
  vi.stubGlobal('document', { createElement: fakeCanvas, querySelector: () => null });
  vi.stubGlobal('ResizeObserver', class { observe() {} });
  vi.stubGlobal('requestAnimationFrame', (done: (time: number) => void) => setImmediate(done, 0));
});

/** Run on their own screens, not as a level session. */
const OTHER = /^(clutch|drill|warmup)/;
const only = process.env.ONLY?.split(',');
const ids = readdirSync(new URL('../../content/levels', import.meta.url))
  .map((file) => file.replace(/\.json$/, ''))
  .filter((id) => (only ? only.includes(id) : !OTHER.test(id)));

/** Town scenes with no level file yet: the three lights of town.5. */
const SCENES: Record<string, () => { level: Level; roads: Record<PieceId, Road> }> = { 'town.5': lights };

const rect = { x: 0, y: 0, width: 120, height: 70 };
const MIRRORS: Record<MirrorId, typeof rect> = { insideMirror: rect, leftMirror: rect, rightMirror: rect, roadMirror: rect };

/** The fullest pictures of a level. */
async function fullest(id: string) {
  const worst = { draws: 0, triangles: 0, mirror: 0, at: '', who: [] as Draw[] };
  const { level, roads } = SCENES[id]?.() ?? loadLevel(id);
  const canvas = fakeCanvas();
  const stage = createStage(canvas as unknown as HTMLCanvasElement, {
    quality: 'medium',
    mirrors: () => MIRRORS,
    driving: () => true,
    title: () => false,
    reducedMotion: () => true,
    watching: () => false,
    coach: () => ({ visible: false }) as never,
    onContext() {},
    failed() {
      throw new Error('a vehicle did not load');
    },
  });
  for (const pass of level.passes) {
    const run = createSim(config({ levelId: level.id, pass: pass.id, variant: pass.variants[0]!.id, vehicle: level.defaults.vehicle }), level, roads);
    stage.load(run);
    await vi.waitFor(() => expect(canvas.dataset.ready).toBe('true'), { timeout: 20_000, interval: 1 });
    const player = run.world.player;
    for (const view of ['tilted', 'driver'] as const) {
      for (const piece of run.path.pieces) {
        const road = piece.road;
        for (let u = 0; u < road.length; u += 10) {
          const s = piece.rev ? road.length - u : u;
          const i = Math.min(road.x.length - 1, Math.round(s / road.step));
          Object.assign(player, { piece: road.id, s: u, rev: piece.rev, speed: 8, x: road.x[i], y: road.y[i], z: road.z[i] });
          player.heading = road.heading[i]! + (piece.rev ? Math.PI : 0);
          // Read by the camera to see into a bend; the sim alone sets it in play.
          Object.defineProperty(run.progress, 'u', { value: piece.start + u, configurable: true });
          const at = { player: { ...player }, actors: run.world.actors.map((a) => ({ ...a })) };
          // The first picture moves the camera and the road users there; then each open mirror has its pass.
          for (let turn = 0; turn < 5; turn++) {
            clock += 200;
            stage.draw(at, at, 1, view, run.world, 5);
            if (turn) worst.mirror = Math.max(worst.mirror, stage.mirrorStats()?.calls ?? 0);
          }
          const triangles = picture.main.reduce((sum, d) => sum + d.triangles, 0);
          worst.triangles = Math.max(worst.triangles, triangles);
          if (picture.main.length > worst.draws) Object.assign(worst, { draws: picture.main.length, at: `${pass.id} ${view} ${road.id} ${u}`, who: picture.main });
        }
      }
    }
  }
  return worst;
}

/**
 * Not yet inside: these hold the numbers where they are.
 * The free road has the most road users, each walker in moving parts.
 */
const OVER: Record<string, Partial<typeof LIMITS>> = {
  busy: { draws: 70, mirror: 28 },
};

describe('the drawing limits', () => {
  for (const id of [...ids, ...Object.keys(SCENES).filter((id) => !only || only.includes(id))]) {
    it(`${id}`, { timeout: 120_000 }, async () => {
      const found = await fullest(id);
      console.log(`draws ${id}: ${found.draws} draws, ${Math.round(found.triangles)} triangles, mirror ${found.mirror}, at ${found.at}`);
      if (process.env.WHO) {
        const rows = new Map<string, { n: number; triangles: number }>();
        for (const d of found.who) {
          const key = `${d.name.replace(/\d+-\d+/, 'N')} | ${d.material}`;
          const row = rows.get(key) ?? { n: 0, triangles: 0 };
          rows.set(key, { n: row.n + 1, triangles: row.triangles + d.triangles });
        }
        console.log([...rows].sort((a, b) => b[1].n - a[1].n).map(([k, r]) => `who ${id} | ${k} | ${r.n} | ${Math.round(r.triangles)}`).join('\n'));
      }
      const limits = { ...LIMITS, ...OVER[id] };
      expect.soft(found.draws, 'draws').toBeLessThanOrEqual(limits.draws);
      expect.soft(found.triangles, 'triangles').toBeLessThanOrEqual(limits.triangles);
      expect.soft(found.mirror, 'mirror draws').toBeLessThanOrEqual(limits.mirror);
    });
  }
});
