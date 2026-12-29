/**
 * The landmarks of P16. Stations come from the road's own data; sides, set-backs
 * and the people come from `content/scenery/P16.json`.
 */
import { Group, type Mesh } from 'three';
import type { Landmark, Road } from '../../sim/types.ts';
import { litMaterial, Parts } from '../kit.ts';
import { makeWalker } from '../traffic/people.ts';
import { type House, type SceneryOptions, type Stretch } from '../road/scenery.ts';
import { buildBusStop } from './busStop.ts';
import { addStanding, type Stand } from './figures.ts';
import { buildHill } from './hill.ts';
import { buildMasjid } from './masjid.ts';
import { facingRoad, type Side, signOf, spot } from './place.ts';
import { buildTeaStall, makeSteam } from './teaStall.ts';
import { buildTransformerStop } from './transformerStop.ts';

type LandmarkName = Landmark['kind'] | 'hill';

export interface LandmarkPlace {
  kind: LandmarkName;
  /** What the landmark test page calls it. Never a name board in the picture. */
  label: string;
  side: Side;
  /** Metres from the firm edge to the landmark's front. */
  back: number;
  /** Degrees it is turned towards a driver coming up the road. */
  toDriver?: number;
  unconfirmed: boolean;
  question: string;
}

export interface Walk {
  look: number;
  s: number;
  side: Side;
  /** Metres past the firm edge. */
  out: number;
  /** Metres walked each way. */
  reach: number;
}

export interface LandmarkContent {
  road: string;
  landmarks: LandmarkPlace[];
  walkers: Walk[];
  scenery: {
    seed: number;
    poles?: Side;
    houses?: House[];
    clear?: Stretch[];
  };
}

export const sceneryOptions = (content: LandmarkContent): SceneryOptions => content.scenery;

/** The station a landmark is drawn at. The hill stands opposite the transformer. */
export function stationOf(road: Road, kind: LandmarkName): number {
  const mark = road.landmarks!.find((l) => l.kind === (kind === 'hill' ? 'transformerStop' : kind))!;
  return mark.to === undefined ? mark.s : (mark.s + mark.to) / 2;
}

/** People waiting or passing at a landmark, in its own frame. */
const PEOPLE: Record<Landmark['kind'], Stand[]> = {
  transformerStop: [
    { look: 2, x: 1.6, z: -1.0, turn: Math.PI + 0.3, y: 0.25 },
    { look: 3, x: 3.4, z: -1.4, turn: Math.PI - 0.4, y: 0.25 },
  ],
  masjid: [
    { look: 0, x: 3.6, z: -4.5, turn: Math.PI * 0.8 },
    { look: 5, x: 4.5, z: -4.8, turn: -Math.PI * 0.75 },
  ],
  // The keeper behind the counter, and a customer with his glass.
  teaStall: [
    { look: 0, x: 0.9, z: -1.1, turn: Math.PI },
    { look: 5, x: 0.6, z: 0.9, turn: -0.4 },
  ],
  busStop: [
    { look: 1, x: -1.4, z: -1.0, turn: Math.PI, y: 0.25 },
    { look: 4, x: -0.6, z: -1.1, turn: Math.PI + 0.5, y: 0.25 },
    { look: 2, x: 2.2, z: -0.9, turn: Math.PI - 0.5, y: 0.25 },
  ],
};

const BUILD: Record<Landmark['kind'], (p: Parts) => void> = {
  transformerStop: buildTransformerStop,
  masjid: buildMasjid,
  teaStall: buildTeaStall,
  busStop: buildBusStop,
};

function buildOne(road: Road, place: LandmarkPlace): Group {
  const group = new Group();
  group.name = place.kind;
  const s = stationOf(road, place.kind);
  if (place.kind === 'hill') {
    group.add(buildHill(road, s, place.side));
    return group;
  }
  const parts = new Parts();
  BUILD[place.kind](parts);
  const frame = new Group();
  frame.applyMatrix4(facingRoad(road, s, place.side, place.back, place.toDriver));
  const mesh = addStanding(parts.mesh(place.kind), PEOPLE[place.kind]);
  if (place.kind === 'masjid') mesh.material = litMaterial;
  frame.add(mesh);
  if (place.kind === 'teaStall') frame.add(makeSteam());
  group.add(frame);
  return group;
}

/**
 * All the landmarks. `step(seconds)` moves the walkers and the steam;
 * `dispose` frees what the landmarks own.
 */
export function buildLandmarks(road: Road, content: LandmarkContent) {
  const group = new Group();
  group.name = 'landmarks';
  const marks = content.landmarks.map((place) => buildOne(road, place));
  if (marks.length) group.add(...marks);

  const walkers = content.walkers.map((walk) => {
    const person = makeWalker(walk.look);
    group.add(person);
    return { walk, person };
  });

  const moving: ((seconds: number) => void)[] = [];
  group.traverse((o) => {
    if (o.name !== 'walker' && o.userData.step) moving.push(o.userData.step);
  });

  function step(seconds: number): void {
    for (const move of moving) move(seconds);
    for (const { walk, person } of walkers) {
      // There and back at a stroll, 1 m a second.
      const turn = (seconds + walk.look * 7) % (walk.reach * 4);
      const forward = turn < walk.reach * 2;
      const along = (forward ? turn : walk.reach * 4 - turn) - walk.reach;
      const at = spot(road, walk.s + along, walk.side, walk.out);
      person.position.set(at.x, at.y, at.z);
      person.rotation.y = -at.heading + (forward ? 0 : Math.PI) + signOf(walk.side) * 0.04;
      person.userData.step(seconds * 4.5);
    }
  }
  step(0);

  function dispose(): void {
    group.traverse((o) => (o as Mesh).geometry?.dispose());
    group.removeFromParent();
  }

  return { group, marks, walkers: walkers.map((w) => w.person), step, dispose };
}
