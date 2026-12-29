/** The people of a level who come out to meet the car once it stands in its bay. */
import { Group, type Object3D } from 'three';
import { CAST_LIST, type CastId } from '../render/cast/index.ts';
import { standStill } from '../render/still.ts';

export interface Person {
  piece: string;
  s: number;
  t: number;
  look: CastId;
  /** Degrees from the driver's heading. */
  turn: number;
}

/** A little over life size, so that they read from the tilted camera. */
const SIZE = 1.25;
/** Metres from the bay, and m/s, that count as parked. */
const AT_BAY = 2.5;
const STANDING = 0.1;

export interface Eye {
  x: number;
  y: number;
  z: number;
  speed: number;
}

export function createWelcome(people: Object3D[], bay: { x: number; z: number } | undefined) {
  for (const model of people) model.scale.setScalar(SIZE);
  const group = new Group();
  group.name = 'welcome';
  if (people.length) group.add(...standStill(people));
  group.visible = !bay;
  return {
    group,
    step(eye: Eye): void {
      if (bay) group.visible = Math.hypot(eye.x - bay.x, eye.z - bay.z) < AT_BAY && Math.abs(eye.speed) < STANDING;
    },
  };
}

export const makePerson = (person: Person): Group => CAST_LIST[person.look].make();
