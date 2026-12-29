/**
 * What a level has beside and on its road, read from data: the scenery file of
 * the level, side roads and yards of `roads/`, and the landmarks it names. A new
 * level needs only its files.
 */
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { makeParkedCar } from '../../render/traffic/cars.ts';
import { makeSchoolChildren } from '../../render/cast/people.ts';
import { makePothole } from '../../render/cast/road.ts';
import { buildGroundMesh } from '../../render/road/groundsMesh.ts';
import { buildSideRoad, buildYard } from '../../render/road/junctionMesh.ts';
import { Parts } from '../../render/kit.ts';
import { drawActor } from '../../render/cast/drawn.ts';
import { buildLandmarks, type LandmarkContent, type LandmarkPlace } from '../../render/landmarks/index.ts';
import { MIRROR_LAYER } from '../../render/player/mirrors.ts';
import type { SceneryOptions, Stretch } from '../../render/road/scenery.ts';
import { addPaint, type Paint } from '../../render/town/paint.ts';
import { addFronts, addStreet, FOOTPRINT, type Street } from '../../render/town/street.ts';
import { edgeT, type SideRoad, type YardLayout } from '../../sim/road/junction.ts';
import { lanePoint, pieceLength } from '../../sim/road/lane.ts';
import { heightAt } from '../../sim/road/surface.ts';
import type { ActorType, Road } from '../../sim/types.ts';
import { cone } from './marks.ts';
import type { Sim } from '../../sim/world.ts';
import { standStill } from '../../render/still.ts';
import { createWelcome, type Eye, makePerson, type Person } from '../welcome.ts';

interface Span {
  piece: string;
  /** Stations and sides are as the driver meets them. */
  rev?: boolean;
  from: number;
  to: number;
  variants?: string[];
}

/** `content/scenery/<id>.json`: one road in `road`, or several in `roads`. */
export interface LevelScenery {
  road?: string;
  scenery?: Partial<SceneryOptions>;
  /** A piece that is a copy of another road names its `landmarks` file and `yard` layout. */
  roads?: Record<string, Partial<SceneryOptions> & { landmarks?: string; yard?: string }>;
  /** A road piece with its own landmark file, or the landmarks written out, each at its own station. */
  landmarks?: string | (LandmarkPlace & { s?: number })[];
  /** People who walk the roadside, as in a landmark file. */
  walkers?: LandmarkContent['walkers'];
  /** People, animals and vehicles that only stand beside the road. */
  stands?: Stand[];
  paintedHumps?: { piece: string; s: number }[];
  /** Town road paint, and the shops and street things beside it. */
  paint?: Paint[];
  street?: Street[];
  school?: Span & { side: 'left' | 'right' };
  scrapedRoad?: Span[];
  shade?: Span[];
  /** Variant ids with a low evening sun. */
  lowSun?: string[];
  people?: Person[];
  /** Side roads this level alone has, shaped as in `roads/*-junction.json`. */
  sideRoads?: SideRoad[];
  /** A stretch to back into or wait in: an apron off the left edge with a painted line along it. */
  widePlaces?: (Span & { passes?: string[] })[];
  /** A band painted across the left half, where the lesson says to stop. */
  stopBands?: { piece: string; s: number; passes?: string[] }[];
}

interface Stand {
  piece: string;
  s: number;
  t: number;
  /** Degrees from the driver's heading. */
  turn: number;
  type: ActorType;
  look?: string;
  /** Absent means every pass. */
  passes?: string[];
}

/** Standing things are merged by stretches this long, so that far ones are left out. */
const STRETCH = 120;

const scenery = import.meta.glob<LevelScenery>('../../../content/scenery/*.json', { eager: true, import: 'default' });
const junctions = Object.values(import.meta.glob<SideRoad>('../../../roads/*-junction.json', { eager: true, import: 'default' }));
const yards = Object.values(import.meta.glob<YardLayout>('../../../roads/yard*.json', { eager: true, import: 'default' }));

/** Two yards on one road: only the one this pass drives in is built. */
const inStretch = (layout: YardLayout, { from, to }: { from: number; to: number }): boolean =>
  layout.floor.some(([s]) => s >= from && s <= to);

export const levelScenery = (id: string): LevelScenery => scenery[`../../../content/scenery/${id}.json`] ?? {};

const landmarkFile = (name: string) => scenery[`../../../content/scenery/${name}.json`] as unknown as LandmarkContent;

/** The landmarks that stand on one road piece of a level. */
function landmarksOf(id: string, road: string): LandmarkContent | undefined {
  const file = levelScenery(id);
  const copied = file.roads?.[road]?.landmarks;
  if (copied) return { ...landmarkFile(copied), road };
  const marks = typeof file.landmarks === 'string' ? landmarkFile(file.landmarks) : undefined;
  return marks?.road === road ? marks : undefined;
}

/** The side roads that leave one road piece in this level. */
const sideRoadsOf = (id: string, road: string): SideRoad[] =>
  [...junctions, ...(levelScenery(id).sideRoads ?? [])].filter((j) => j.piece === road);

/** Scenery options of one road piece of a level, with plants kept off its side roads. */
export function optionsFor(run: Sim, road: Road): Partial<SceneryOptions> {
  const file = levelScenery(run.world.level.id);
  const marks = landmarksOf(run.world.level.id, road.id);
  const given = file.roads?.[road.id] ?? (file.road === road.id ? file.scenery : undefined);
  const own = marks ? { ...marks.scenery, ...given } : given;
  const side = sideRoadsOf(run.world.level.id, road.id);
  const gaps: Stretch[] = side.map((j) => ({ from: j.s - j.width - 2, to: j.s + j.width + 2, side: j.side }));
  for (const item of file.street ?? []) {
    if (item.piece !== road.id || !('side' in item)) continue;
    gaps.push({ from: item.s - FOOTPRINT[item.kind], to: item.s + FOOTPRINT[item.kind], side: item.side });
  }
  if (!gaps.length) return { ...own };
  return { ...own, clear: [...(own?.clear ?? []), ...gaps] };
}

/** Made ground is raised this far over the scenery's. */
const LIFT = 0.04;
const see = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
const SHADOW = see(0x10200f, 0.34);
const SCRAPE = see(0xd8d0c0, 0.45);
const HUMP = new MeshBasicMaterial({ color: 0xf4ecd8 });
const APRON = new MeshBasicMaterial({ color: 0x8a8490 });
const BAND = new MeshBasicMaterial({ color: 0xffc53d });

/** A flat strip laid on the road between `from` and `to`, `left` to `right` of the centre. */
function strip(road: Road, rev: boolean, from: number, to: number, left: number, right: number, material: MeshBasicMaterial): Mesh {
  const rows = Math.max(1, Math.ceil(to - from));
  const at = { x: 0, z: 0, heading: 0 };
  const length = pieceLength(road);
  const corner = (s: number, t: number): [number, number, number] => {
    lanePoint(road, s, t, rev, at);
    return [at.x, heightAt(road, rev ? length - s : s, rev ? -t : t) + 0.03, at.z];
  };
  const position: number[] = [];
  for (let i = 0; i < rows; i++) {
    const a = from + ((to - from) * i) / rows;
    const b = from + ((to - from) * (i + 1)) / rows;
    const [p, q, r, s] = [corner(a, left), corner(a, right), corner(b, right), corner(b, left)];
    position.push(...p, ...q, ...r, ...p, ...r, ...s);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  return new Mesh(g, material);
}

function at(road: Road, s: number, t: number) {
  return lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 });
}

/** Puts `model` beside or on the road, turned `degrees` from the driver's heading. */
function put(model: Object3D, road: Road, s: number, t: number, rev = false, degrees = 0): Object3D {
  const at = { x: 0, z: 0, heading: 0 };
  lanePoint(road, s, t, rev, at);
  model.position.set(at.x, heightAt(road, rev ? pieceLength(road) - s : s, rev ? -t : t), at.z);
  model.rotation.y = -(at.heading + (degrees * Math.PI) / 180);
  return model;
}

/** A tree crown that hangs over the road edge. */
function crown(): Mesh {
  const parts = new Parts();
  parts.box('wood', 0.3, 4.4, 0.3, 1.4, 2.2, 0);
  parts.ball('leafDeep', 1.7, 0.6, 5.2, 0, [1.3, 0.6, 1]);
  parts.ball('leaf', 1.3, -0.6, 5, 0.8, [1.2, 0.6, 1]);
  return parts.mesh('crown');
}

function school(road: Road, mark: NonNullable<LevelScenery['school']>): Group {
  const group = new Group();
  const rev = !!mark.rev;
  const sign = mark.side === 'left' ? -1 : 1;
  const edge = 4;
  const parts = new Parts();
  const at = { x: 0, z: 0, heading: 0 };
  for (let s = mark.from; s <= mark.to; s += 2) {
    lanePoint(road, s, sign * edge, rev, at);
    const y = heightAt(road, rev ? pieceLength(road) - s : s, rev ? -sign * edge : sign * edge);
    parts.box('concrete', 0.12, 1.1, 0.12, at.x, y + 0.55, at.z, 0, -at.heading, 0);
    for (const h of [0.55, 0.95]) parts.box('signWhite', 0.05, 0.1, 2.05, at.x, y + h, at.z, 0, -at.heading, 0);
  }
  group.add(parts.mesh('fence'));
  for (const k of [0.3, 0.65]) {
    group.add(put(makeSchoolChildren(), road, mark.from + (mark.to - mark.from) * k, sign * (edge + 1.2), rev, sign * -90));
  }
  return group;
}

/** What a level writes out itself for one road: its landmarks, the walkers and whatever stands. */
function roadside(file: LevelScenery, road: Road, pass: string) {
  const parts: ReturnType<typeof buildLandmarks>[] = [];
  const groups: Group[] = [];
  // Landmarks and walkers belong to the file's one road; what stands names its own piece.
  const own = file.road === road.id;
  const content = { road: road.id, scenery: { seed: 0 } };
  for (const place of own && Array.isArray(file.landmarks) ? file.landmarks : []) {
    // A landmark's station is read from its road, so each gets a road that holds only its own.
    const at = { ...road, landmarks: [{ kind: place.kind, s: place.s! }] } as Road;
    parts.push(buildLandmarks(at, { ...content, landmarks: [place], walkers: [] }));
  }
  if (own && file.walkers) parts.push(buildLandmarks(road, { ...content, landmarks: [], walkers: file.walkers }));
  const stretches = new Map<number, Object3D[]>();
  for (const stand of file.stands ?? []) {
    if (stand.piece !== road.id || (stand.passes && !stand.passes.includes(pass))) continue;
    const key = Math.floor(stand.s / STRETCH);
    const model = put(drawActor(stand.type, stand.look).model, road, stand.s, stand.t, false, stand.turn);
    stretches.set(key, [...(stretches.get(key) ?? []), model]);
  }
  for (const models of stretches.values()) {
    const group = new Group();
    group.add(...standStill(models));
    groups.push(group);
  }
  return { parts, groups };
}

/** Town paint and street things of all these roads, as one mesh to save draws. */
export function dressTown(run: Sim, roads: Road[]): Group {
  const file = levelScenery(run.world.level.id);
  const parts = new Parts();
  addPaint(parts, roads, (file.paint ?? []).filter((mark) => !mark.passes || mark.passes.includes(run.pass.id)));
  addStreet(parts, roads, file.street ?? []);
  addFronts(parts, roads, run.world.level.blockers ?? []);
  const group = new Group();
  if (!parts.triangles) return group;
  const mesh = parts.mesh('town');
  mesh.layers.enable(MIRROR_LAYER);
  group.add(mesh);
  return group;
}

/** Everything of this run that lies on one road piece. */
export function dressRoad(run: Sim, road: Road) {
  const group = new Group();
  const { world, pass } = run;
  const file = levelScenery(world.level.id);
  const variant = world.config.variant;
  const here = (span: Span) => span.piece === road.id && (!span.variants || span.variants.includes(variant));

  for (const side of sideRoadsOf(world.level.id, road.id)) {
    const built = buildSideRoad(road, side);
    built.position.y = LIFT;
    group.add(built);
  }
  const copiedYard = file.roads?.[road.id]?.yard;
  for (const layout of yards.filter((y) => (y.piece === road.id || y.id === copiedYard) && pass.yard?.piece === road.id && inStretch(y, pass.yard))) {
    const yard = buildYard(road, layout);
    // Neighbours in the last two bays of each row, clear of the ones the lesson uses.
    const neighbours = layout.bays.filter((b) => /[56]$/.test(b.id));
    if (neighbours.length) {
      const parked = neighbours.map((b) => put(makeParkedCar('small', b.t < -10 ? 'silver' : 'maroon'), road, b.s, b.t, false, b.angle));
      yard.add(...standStill(parked));
    }
    if (layout.cones?.length) yard.add(...standStill(layout.cones.map(([s, t]) => put(cone(), road, s, t as number))));
    yard.traverse((o) => o.layers.enable(MIRROR_LAYER));
    // Clear of the scenery's ground, which lies at the same height.
    yard.position.y = LIFT;
    group.add(yard);
  }
  const ground = run.ground?.layout.piece === road.id ? buildGroundMesh(road, run.ground, pass.ground?.shape === 'garage') : undefined;
  if (ground) {
    ground.group.traverse((o) => o.layers.enable(MIRROR_LAYER));
    ground.group.position.y = LIFT;
    ground.show(0);
    group.add(ground.group);
  }
  for (const hump of (file.paintedHumps ?? []).filter((h) => h.piece === road.id)) {
    // Some variants have no hump at a painted place.
    const length = road.humps?.find((h) => Math.abs(h.s - hump.s) < 1)?.length;
    if (!length) continue;
    for (let k = 0.3; k + 0.45 < length; k += 0.9) {
      group.add(strip(road, false, hump.s + k, hump.s + k + 0.45, edgeT(road, hump.s, 'left'), edgeT(road, hump.s, 'right'), HUMP));
    }
  }
  for (const { s, t, length, width, water } of road.potholes ?? []) {
    const hole = put(makePothole(water), road, s + length / 2, t);
    // The model is 2.4 by 2.9 m, and lies flat on a road that falls to its edges.
    hole.scale.set(width / 2.4, 1, length / 2.9);
    hole.position.y += 0.02;
    group.add(hole);
  }
  const ofPass = (mark: { passes?: string[] }) => !mark.passes || mark.passes.includes(pass.id);
  for (const span of (file.widePlaces ?? []).filter((each) => here(each) && ofPass(each))) {
    const edge = edgeT(road, span.from, 'left');
    group.add(strip(road, false, span.from, span.to, edge - 1.7, edge, APRON));
    group.add(strip(road, false, span.from, span.to, edge - 1.85, edge - 1.7, BAND));
    for (const s of [span.from, span.to - 0.3]) group.add(strip(road, false, s, s + 0.3, edge - 1.7, edge, BAND));
  }
  for (const band of (file.stopBands ?? []).filter((each) => each.piece === road.id && ofPass(each))) {
    group.add(strip(road, false, band.s - 0.4, band.s + 0.4, edgeT(road, band.s, 'left'), 0, BAND));
  }
  for (const span of (file.scrapedRoad ?? []).filter(here)) {
    for (const t of [-2, -1.2, -0.5]) group.add(strip(road, !!span.rev, span.from, span.to, t, t + 0.18, SCRAPE));
  }
  for (const span of (file.shade ?? []).filter(here)) {
    group.add(strip(road, !!span.rev, span.from, span.to, -3, 3, SHADOW));
    for (let s = span.from + 4; s < span.to; s += 9) group.add(put(crown(), road, s, -4.2, !!span.rev, 180));
  }
  if (file.school?.piece === road.id) group.add(school(road, file.school));

  const bay = pass.parkIn?.piece === road.id ? at(road, pass.parkIn.s, pass.parkIn.t) : undefined;
  const waiting = (file.people ?? []).filter((p) => p.piece === road.id);
  const welcome = createWelcome(waiting.map((p) => put(makePerson(p), road, p.s, p.t, false, p.turn)), bay);
  group.add(welcome.group);
  const marks = landmarksOf(world.level.id, road.id);
  const landmarks = marks ? buildLandmarks(road, marks) : undefined;
  if (landmarks) group.add(landmarks.group);
  const own = roadside(file, road, pass.id);
  for (const part of [...own.parts.map((p) => p.group), ...own.groups]) group.add(part);
  const step = (seconds: number, eye: Eye): void => {
    ground?.show(run.reached);
    landmarks?.step(seconds);
    for (const part of own.parts) part.step(seconds);
    welcome.step(eye);
  };
  return { group, step };
}
