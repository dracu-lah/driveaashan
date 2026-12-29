/** The cast by name. `lesson` is what a driver learns from each; */
import type { Group } from 'three';
import * as animals from './animals.ts';
import * as people from './people.ts';
import * as riders from './riders.ts';
import * as road from './road.ts';
import * as vehicles from './vehicles.ts';

interface Member {
  make: () => Group;
  lesson: string;
}

export const CAST_LIST = {
  schoolChildren: { make: people.makeSchoolChildren, lesson: 'Slow near a school; one child may run' },
  crossingHelper: { make: people.makeCrossingHelper, lesson: 'Stop for the board' },
  trafficPolice: { make: people.makeTrafficPolice, lesson: 'The officer outranks signs and lines' },
  umbrellaElder: { make: people.makeUmbrellaElder, lesson: 'The umbrella hides their view of you' },
  phoneWalker: { make: people.makePhoneWalker, lesson: 'They have not seen you' },
  wheelchairUser: { make: people.makeWheelchairUser, lesson: 'Low and slow: wait, then pass wide' },
  headLoad: { make: people.makeHeadLoad, lesson: 'Cannot turn the head to look: pass wide' },
  roadWorker: { make: people.makeRoadWorker, lesson: 'Work zone: 25 km/h or less' },
  familyScooter: { make: riders.makeFamilyScooter, lesson: 'Extra gap; a loaded scooter wobbles' },
  deliveryRider: { make: riders.makeDeliveryRider, lesson: 'May squeeze past: mirror before you turn' },
  fishSeller: { make: riders.makeFishSeller, lesson: 'Stops at any house without warning' },
  cow: { make: animals.makeCow, lesson: 'Stop or crawl; no horn' },
  sleepingDog: { make: animals.makeSleepingDog, lesson: 'Look at the road near you; go round slowly' },
  ambulance: { make: vehicles.makeAmbulance, lesson: 'Move left and let it pass' },
  tipper: { make: vehicles.makeTipper, lesson: 'Long stopping distance; do not cut in' },
  goodsAuto: { make: vehicles.makeGoodsAuto, lesson: 'Load sticks out behind: keep back' },
  pushcart: { make: vehicles.makePushcart, lesson: 'Walking pace: overtake only when clear' },
  parkedLorry: { make: vehicles.makeParkedLorry, lesson: 'Stop behind, check, then go round' },
  pothole: { make: road.makePothole, lesson: 'Water hides depth: slow, do not swerve' },
  speedBreaker: { make: road.makeSpeedBreaker, lesson: 'Read the shadow; brake before it' },
  dugEdge: { make: road.makeDugEdge, lesson: 'Branches on the road mean danger ahead' },
  barricade: { make: road.makeBarricade, lesson: 'The lane is closed: give way' },
  coconutLeaf: { make: road.makeCoconutLeaf, lesson: 'Slow and steer round after a mirror look' },
  openDrain: { make: road.makeOpenDrain, lesson: 'Never put a wheel past the edge' },
  levelCrossing: { make: road.makeLevelCrossing, lesson: 'Stop at the gate; never go round it' },
} satisfies Record<string, Member>;

export type CastId = keyof typeof CAST_LIST;
