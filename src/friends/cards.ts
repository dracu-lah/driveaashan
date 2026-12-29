/**
 * The parking cards friends can play: a level pass each, with what its bay
 * needs. `numbers.json` gives each card its number in a link.
 */
import { placeFootprint } from '../sim/contact.ts';
import { blockerOutlines } from '../sim/road/surface.ts';
import { yardSolids } from '../sim/road/solids.ts';
import { placeGround } from '../sim/road/grounds.ts';
import { placeBay, type PlacedBay } from '../sim/bay.ts';
import { nextRandom } from '../sim/rng.ts';
import { ACTOR_SHAPES } from '../sim/traffic.ts';
import type { Level, PieceId, Road, VehicleId } from '../sim/types.ts';
import { VEHICLES } from '../sim/vehicle/index.ts';
import { frontReach } from '../sim/vehicle/shape.ts';
import { createSim } from '../sim/world.ts';
import numbers from '../../content/friends/numbers.json' with { type: 'json' };
import { cardFingerprint } from './fingerprint.ts';
import { quantise, type CardGround } from './path.ts';
import type { Aim } from './score.ts';

interface FriendCard {
  level: string;
  pass: string;
  /** Changes of direction the bay cannot be done without. */
  needed: number;
}

export const CARDS = {
  reverseBay: { level: 'park.1', pass: 'B', needed: 1 },
  angledBay: { level: 'park.2', pass: 'B', needed: 0 },
  narrowGate: { level: 'park.6', pass: 'B', needed: 1 },
  betweenCars: { level: 'park.7', pass: 'B', needed: 1 },
  zigzag: { level: 'park.8', pass: 'B', needed: 1 },
} satisfies Partial<Record<keyof typeof numbers.cards, FriendCard>>;

export type CardId = keyof typeof CARDS;
export const CARD_IDS = Object.keys(CARDS) as CardId[];
/** The card that is played on a level, or null. */
export const cardOf = (level: string): CardId | null => CARD_IDS.find((card) => CARDS[card].level === level) ?? null;
export const isCard = (name: string): name is CardId => Object.hasOwn(CARDS, name);

/** Which variant a seed draws, as a number in the pass. */
export function variantOf(level: Level, passId: string, seed: number): number {
  const { variants } = level.passes.find((p) => p.id === passId)!;
  let left = nextRandom({ rng: seed }) * variants.reduce((sum, v) => sum + v.weight, 0);
  const at = variants.findIndex((v) => (left -= v.weight) < 0);
  return at < 0 ? variants.length - 1 : at;
}

export interface CardFacts {
  ground: CardGround;
  aim: Aim;
  /** The painted bay, in the world. */
  bay?: PlacedBay;
  /** Where the car is to end up, in the units of the path: said of those who did not get there. */
  goal?: { x: number; z: number };
  fingerprint: number;
}

/** Metres round the card's roads that still count as its area. */
const AROUND = 40;

/** What a way on this card is judged and counted against. */
export function cardFacts(card: CardId, level: Level, roads: Record<PieceId, Road>, vehicleId: VehicleId, seed: number): CardFacts {
  const { pass: passId, needed } = CARDS[card];
  const pass = level.passes.find((p) => p.id === passId)!;
  const variant = pass.variants[variantOf(level, passId, seed)]!.id;
  const run = createSim({ levelId: level.id, pass: passId, variant, seed: 1, vehicle: vehicleId, gearbox: 'auto', pathHelp: 'full', assisted: false }, level, roads);
  const { world, path } = run;
  const vehicle = VEHICLES[vehicleId];
  const start = { x: world.player.x, z: world.player.z, heading: world.player.heading };

  const solids = level.blockers
    .filter((b) => path.pieces.some((p) => p.road.id === b.piece))
    .flatMap((b) => blockerOutlines(roads[b.piece]!, b));
  if (pass.ground) {
    const { layout } = placeGround(pass.ground, vehicle);
    solids.push(...yardSolids(roads[layout.piece]!, layout));
  }
  const known = (name: string): string => (Object.hasOwn(numbers.objects, name) ? name : 'wall');
  const parked = world.actors.flatMap((actor) => {
    if (!pass.variants.find((v) => v.id === variant)!.actors.find((a) => a.id === actor.id)?.parkedAt) return [];
    const { front, rear, width } = ACTOR_SHAPES[actor.type];
    const half = width / 2;
    const corners = [[-half, front], [half, front], [half, -rear], [-half, -rear]] as const;
    return [{ object: known(actor.type), points: placeFootprint(corners, actor.x, actor.z, actor.heading, corners.map(() => ({ x: 0, z: 0 }))) }];
  });

  const xs = level.roads.flatMap((id) => [...roads[id]!.x]);
  const zs = level.roads.flatMap((id) => [...roads[id]!.z]);
  const bay = pass.parkIn && placeBay(path, pass.parkIn);
  // A ground has no painted bay of its own: its first place is the goal.
  const place = pass.ground ? placeGround(pass.ground, vehicle).places[0]!.bay : undefined;
  const goal = bay ?? (place && placeBay(path, place));
  return {
    ground: {
      start,
      area: { minX: Math.min(...xs) - AROUND, maxX: Math.max(...xs) + AROUND, minZ: Math.min(...zs) - AROUND, maxZ: Math.max(...zs) + AROUND },
      objects: [...solids.map((o) => ({ object: known(o.type), points: o.points })), ...parked],
    },
    bay,
    goal: goal && quantise({ x: goal.x, z: goal.z, heading: 0 }, start),
    aim: {
      needed,
      bay: bay && quantise({ x: bay.x, z: bay.z, heading: 0 }, start),
      middle: (frontReach(vehicle) - vehicle.rearOverhang) / 2,
    },
    fingerprint: cardFingerprint(level, passId, roads, vehicle),
  };
}
