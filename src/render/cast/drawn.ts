/** What a road user of a level looks like and how it moves, by its type and the `look` in the data. */
import { makePassenger } from '../traffic/passenger.ts';
import type { Group } from 'three';
import type { ActorState, ActorType, Pass } from '../../sim/types.ts';
import * as cars from '../traffic/cars.ts';
import { makeDog, makeWalker } from '../traffic/people.ts';
import { makeTrain } from '../town/train.ts';
import { CAST_LIST, type CastId } from './index.ts';

const PLAIN: Record<ActorType, () => Group> = {
  car: () => cars.makeParkedCar('small'),
  scooter: () => cars.makeScooter(),
  lorry: () => cars.makeTrafficLorry(),
  bus: () => cars.makeTrafficBus(),
  auto: () => cars.makeAutoRickshaw(),
  cycle: () => cars.makeCycle(),
  walker: () => makeWalker(0),
  animal: () => makeDog(),
  train: () => makeTrain(),
};

/** Leg swing of a plain walker, radians per metre walked. */
const STRIDE = 4.6;
/** Slower than this is standing. */
const STILL = 0.1;

/** The `look` of each actor of one variant of a pass. */
export function looksOf(pass: Pass, variant: string): Record<string, string> {
  const actors = pass.variants.find((v) => v.id === variant)?.actors ?? [];
  return Object.fromEntries(actors.flatMap((a) => (a.look ? [[a.id, a.look]] : [])));
}

export function drawActor(type: ActorType, look?: string, atStop = false) {
  const passenger = atStop ? makePassenger() : undefined;
  const id = look && look in CAST_LIST ? (look as CastId) : undefined;
  const model = passenger ? passenger.model : id ? CAST_LIST[id].make() : PLAIN[type]();
  const own = model.userData.step as ((t: number) => void) | undefined;
  // People and hand carts move their legs only while they move; lamps and tails never rest.
  const onFoot = type === 'walker' || id === 'pushcart';
  let clock = 0;
  return {
    model,
    step(state: ActorState, dt: number): void {
      passenger?.wave(state.waving, (clock += dt));
      if (!own) return;
      const moving = Math.abs(state.speed) > STILL;
      if (!id) own(moving ? (clock += Math.abs(state.speed) * dt * STRIDE) : 0);
      else if (moving || !onFoot) own((clock += dt));
    },
  };
}
