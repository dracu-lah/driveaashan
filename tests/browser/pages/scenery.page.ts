/**
 * Test page only, never built into the game.
 * `?view=driver|tilted|top|edge|signs|kinds|houses`, `&s=60`.
 */
import {
  type BufferGeometry,
  Color,
  type Group,
  InstancedMesh,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import P05json from '../../../roads/P05.json';
import { distanceAt, lanePoint, sample, sideSign } from '../../../src/sim/road/lane.ts';
import { blockerOutlines, heightAt } from '../../../src/sim/road/surface.ts';
import type { Prop, Road } from '../../../src/sim/types.ts';
import { Parts, place } from '../../../src/render/kit.ts';
import { MODEL_COLOURS } from '../../../src/render/palette.ts';
import { addAir } from '../../../src/render/road/sky.ts';
import { addHouse, buildScenery, disposeScenery, type SceneryOptions } from '../../../src/render/road/scenery.ts';
import { leafMaterial } from '../../../src/render/clay.ts';
import { KINDS, kindGeometry } from '../../../src/render/road/plants.ts';
import { addSign, SIGN_KINDS } from '../../../src/render/road/signs.ts';
import { firmEdge, Sheet, type Vertex } from '../../../src/render/road/terrain.ts';
import { type BuildProfile, PROFILES } from '../../../tools/roads/profiles.ts';

const road = P05json as unknown as Road;
const bank = (PROFILES.P05 as BuildProfile).blockers![0];
const sign = (id: string, type: Prop['type'], s: number, side: Prop['side']): Prop => ({ id, type, piece: 'P05', s, side });

const OPTIONS: SceneryOptions = {
  seed: 7,
  blockers: [bank, { id: 'wall', type: 'wall', piece: 'P05', from: 164, to: 188, side: 'right', back: 2.6, height: 1.6 }],
  props: [sign('bend', 'sign.bendRight', 30, 'left'), sign('school', 'sign.school', 150, 'left'), sign('limit', 'sign.limit25', 156, 'left')],
  houses: [
    { s: 24, side: 'left', kind: 'tiled' },
    { s: 62, side: 'left', kind: 'flat', paint: 'plasterBlue', back: 6 },
    { s: 144, side: 'left', kind: 'tiled', paint: 'plasterPink', back: 4 },
    { s: 178, side: 'left', kind: 'flat', paint: 'plasterGreen' },
  ],
  rubber: [{ from: 80, to: 108, side: 'left' }],
  poles: 'left',
};

const query = new URLSearchParams(location.search);
const view = query.get('view') ?? 'driver';
const at = Number(query.get('s') ?? 40);

const renderer = new WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);

const scene = new Scene();
addAir(scene);

/** A plain stand-in for the road mesh: asphalt, shoulders and two edge lines. */
function ribbon(from: number, to: number): Mesh {
  const parts = new Parts();
  const sheet = new Sheet();
  const corner = (s: number, t: number, up: number): Vertex => {
    const p = lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 });
    return [p.x, heightAt(road, s, t) + up, p.z];
  };
  for (let s = from; s < to; s += 1) {
    const n = Math.min(to, s + 1);
    const u = distanceAt(road, s);
    for (const side of [-1, 1]) {
      const paved = sample(road, side > 0 ? road.right : road.left, u);
      const firm = firmEdge(road, s, side);
      const strip = (colour: 'interior' | 'signWhite' | 'lateriteCap', a: number, b: number, up: number) =>
        sheet.quad(colour, corner(s, side * a, up), corner(n, side * a, up), corner(n, side * b, up), corner(s, side * b, up));
      strip('interior', 0, paved, 0);
      if (firm > paved) strip('lateriteCap', paved, firm, 0);
      strip('signWhite', paved - 0.22, paved - 0.1, 0.012);
    }
  }
  sheet.addTo(parts);
  return parts.mesh('road');
}

const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 200);
const chunks: Group[] = [];

function lookAlong(s: number, t: number, up: number, ahead: number, aheadUp: number): void {
  const a = lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 });
  camera.position.set(a.x, heightAt(road, Math.max(0, s)) + up, a.z);
  const b = lanePoint(road, s + ahead, 0, false, { x: 0, z: 0, heading: 0 });
  camera.lookAt(b.x, heightAt(road, s + ahead) + aheadUp, b.z);
}

function sheetOfModels(): void {
  const parts = new Parts();
  if (view === 'signs') {
    SIGN_KINDS.forEach((kind, i) => addSign(parts, kind, place((i % 4) * 1.4 - 2.1, i < 4 ? 1.6 : -0.6, 0)));
    camera.position.set(0, 2.2, 6.5);
    camera.lookAt(0, 2, 0);
  } else if (view === 'houses') {
    addHouse(parts, { kind: 'tiled' }, place(-5.5, 0, 0, 0, 0.5, 0));
    addHouse(parts, { kind: 'flat', paint: 'plasterBlue' }, place(5.5, 0, 0, 0, -0.5, 0));
    camera.position.set(0, 6, 17);
    camera.lookAt(0, 1.5, 0);
  } else {
    KINDS.forEach((kind, i) => {
      const mesh = new Mesh(kindGeometry(kind), leafMaterial);
      mesh.position.set((i % 5) * 6 - 12, 0, i < 5 ? -6 : 5);
      scene.add(mesh);
    });
    camera.position.set(0, 8, 21);
    camera.lookAt(0, 2.5, -2);
  }
  if (view !== 'kinds') scene.add(parts.mesh('sheet'));
}

if (view === 'signs' || view === 'houses' || view === 'kinds') sheetOfModels();
else {
  const ends = view === 'sample' ? [[0, 100]] : [[0, 100], [100, 200], [200, road.stations.original.at(-1)!]];
  for (const [from, to] of ends) {
    const chunk = buildScenery(road, from, to, OPTIONS);
    chunks.push(chunk);
    scene.add(chunk, ribbon(from, to));
  }
  if (view === 'tilted') lookAlong(at - 14, -3, 13, 30, 0);
  else if (view === 'top') {
    lookAlong(at - 1, 0, 70, 1.2, 0);
    camera.far = 400;
    scene.fog = null;
  } else if (view === 'edge') lookAlong(at, -0.9, 6, 9, 0);
  else lookAlong(at, -0.9, 1.15, 25, 0.8);
  camera.updateProjectionMatrix();
}

renderer.render(scene, camera);

const count = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;

/** Distance to the first thing drawn, from the road centre towards the bank. */
function bankHits() {
  const side = sideSign(road, bank.side, bank.from, bank.to);
  const outlines = blockerOutlines(road, bank);
  const ray = new Raycaster();
  const still = chunks.map((c) => c.getObjectByName('static')!);
  return outlines.map((outline, i) => {
    // The middle corner of the face, straight out from the road centre.
    const corner = outline.points[2];
    const s = bank.from + ((bank.to - bank.from) / outlines.length) * (i + 0.5);
    const centre = lanePoint(road, s, 0, false, { x: 0, z: 0, heading: 0 });
    const origin = new Vector3(centre.x, 0, centre.z);
    const direction = new Vector3(corner.x - centre.x, 0, corner.z - centre.z);
    const expected = direction.length();
    direction.normalize();
    const cast = (y: number) => {
      origin.y = y;
      ray.set(origin, direction);
      return ray.intersectObjects(still)[0]?.distance ?? null;
    };
    return { expected, side, under: cast(outline.top - 0.05), over: cast(outline.top + 0.05) };
  });
}

/** Screen places of the middle of the road, its edge line and the ground beside it. */
function edgeSamples() {
  const out: { road: [number, number]; line: [number, number]; ground: [number, number] }[] = [];
  const screen = (s: number, t: number): [number, number] => {
    const p = lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 });
    const v = new Vector3(p.x, heightAt(road, s, t), p.z).project(camera);
    return [Math.round(((v.x + 1) / 2) * innerWidth), Math.round(((1 - v.y) / 2) * innerHeight)];
  };
  for (const side of [-1, 1]) {
    for (let s = at + 6; s <= at + 14; s += 2) {
      const paved = sample(road, side > 0 ? road.right : road.left, distanceAt(road, s));
      const firm = firmEdge(road, s, side);
      out.push({ road: screen(s, side * (paved - 0.6)), line: screen(s, side * (paved - 0.16)), ground: screen(s, side * (firm + 0.25)) });
    }
  }
  return out;
}

function report() {
  const first = chunks[0];
  const meshes = (first?.children ?? []) as Mesh[];
  const perMesh = meshes.map((m) => ({
    name: m.name,
    triangles: count(m.geometry) * (m instanceof InstancedMesh ? m.count : 1),
  }));
  const amber = Object.entries(MODEL_COLOURS)
    .filter(([name]) => /^(grass|soil|laterite|leaf|palm|areca|rubber|nut|plaster|roof|wood|concrete|wire|sign)/.test(name))
    .filter(([, hex]) => {
      const hsl = new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, 'srgb');
      return hsl.h * 360 > 28 && hsl.h * 360 < 58 && hsl.s > 0.6 && hsl.l > 0.3 && hsl.l < 0.72;
    })
    .map(([name]) => name);
  const info = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs!.length };
  return {
    ...info,
    perMesh,
    kinds: Object.fromEntries(KINDS.map((k) => [k, count(kindGeometry(k))])),
    amber,
    hits: chunks.length > 1 ? bankHits() : [],
    edges: view === 'edge' || view === 'driver' ? edgeSamples() : [],
  };
}

const result = report();

function leave() {
  const before = renderer.info.memory.geometries;
  for (const chunk of chunks) disposeScenery(chunk);
  return { before, after: renderer.info.memory.geometries };
}

Object.assign(window, { report: result, leave });
document.body.dataset.ready = 'true';
