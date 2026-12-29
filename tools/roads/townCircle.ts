/**
 * One roundabout, driven clockwise. The line runs along the kerb of the island:
 * the island is right of it. Each arm has a way in and a way out, and the ring is
 * cut where they join, so any route uses each piece once.
 */
import { ahead, HALF_WIDTH, road, round, write, type Point, type Pose, type Segment } from './townParts.ts';

const ISLAND = 8.5;
/** Planting in the middle of the island: it hides the far side of the ring. */
const PLANTING = { x: 0, z: 0, radius: 5.5, height: 1.9 };
/** Radius of the left bend into and out of the ring. */
const ENTRY = 12;
/** Paved ring, from the island kerb out. */
const RING = 5;
/** Where an arm ends, from the middle: the bend from there just touches the island. */
const MOUTH = Math.sqrt(ISLAND ** 2 + 2 * ISLAND * ENTRY);
/** How far round from its arm a way in joins the ring. */
const SPREAD = Math.atan(ENTRY / MOUTH);
const BEND = Math.PI / 2 - SPREAD;
/** Points on each bend of the outline, and on the island. */
const PARTS = 16;
const ROUND = 48;

const ARMS = ['south', 'west', 'north', 'east'] as const;
const MIDDLE: Point = [0, 0];
const bearing = (i: number): number => Math.PI + (i * Math.PI) / 2;

const onIsland = (angle: number): Pose => ({ at: ahead(MIDDLE, angle, ISLAND), heading: angle + Math.PI / 2 });

/** The outer kerb of a way in, from the mouth: `ENTRY - width` from the centre of its bend. */
function kerb(arm: number): Point[] {
  const out = bearing(arm);
  const centre = ahead(ahead(MIDDLE, out, MOUTH), out + Math.PI / 2, ENTRY);
  return Array.from({ length: PARTS + 1 }, (_, i) => {
    const share = i / PARTS;
    const radius = ENTRY - HALF_WIDTH - (RING - HALF_WIDTH) * share;
    return ahead(centre, out - Math.PI / 2 - BEND * share, radius);
  });
}

export function roundabout(id: string, arms: Record<(typeof ARMS)[number], Segment[]>): void {
  const turns: string[] = [];
  const piece = (name: string, from: Pose, length: number, curve: number, left: [number, number], right: [number, number]) => {
    turns.push(`${id}-${name}`);
    road(`${id}-${name}`, from, [[length, curve]], { left, right, turn: true });
  };
  const ring: [number, number] = [RING, RING];
  const island: [number, number] = [0, 0];
  ARMS.forEach((name, i) => {
    const out = bearing(i);
    const mouth = { at: ahead(MIDDLE, out, MOUTH), heading: out };
    road(`${id}-${name}`, mouth, arms[name]);
    piece(`in-${name}`, { at: mouth.at, heading: out + Math.PI }, BEND * ENTRY, -1 / ENTRY, [HALF_WIDTH, RING], [HALF_WIDTH, 0]);
    piece(`out-${name}`, onIsland(out - SPREAD), BEND * ENTRY, -1 / ENTRY, [RING, HALF_WIDTH], [0, HALF_WIDTH]);
    // Past this arm: from where its way out leaves to where its way in joins.
    piece(`pass-${name}`, onIsland(out - SPREAD), 2 * SPREAD * ISLAND, 1 / ISLAND, ring, island);
    piece(`link-${name}`, onIsland(out + SPREAD), (Math.PI / 2 - 2 * SPREAD) * ISLAND, 1 / ISLAND, ring, island);
  });
  // The U-turn leaves by the arm it came by, so that one is in the files twice.
  road(`${id}-south-back`, { at: ahead(MIDDLE, bearing(0), MOUTH), heading: bearing(0) }, arms.south);

  const edges = ARMS.map((_, i) => {
    const next = (i + 1) % ARMS.length;
    const [from, to] = [bearing(i) + SPREAD, bearing(i) + Math.PI / 2 - SPREAD];
    const outer = Array.from({ length: PARTS / 2 - 1 }, (_, k) => ahead(MIDDLE, from + ((to - from) * (k + 1)) / (PARTS / 2), ISLAND + RING));
    // The way out of the next arm mirrors its way in.
    const axis = bearing(next);
    const mirrored = kerb(next).map(([x, z]): Point => {
      const [sin, cos] = [Math.sin(axis), -Math.cos(axis)];
      const along = x * sin + z * cos;
      return [2 * along * sin - x, 2 * along * cos - z];
    });
    return [...kerb(i), ...outer, ...mirrored.reverse()].map(([x, z]): Point => [round(x), round(z)]);
  });
  const outer = edges.flat();
  // A cut with no width joins the island to the outline, so that the island is not paved.
  const cut = Math.atan2(outer[0]![0], -outer[0]![1]);
  const hole = Array.from({ length: ROUND + 1 }, (_, k): Point => {
    const [x, z] = ahead(MIDDLE, cut - (2 * Math.PI * k) / ROUND, ISLAND);
    return [round(x), round(z)];
  });
  write(`${id}-box`, {
    schema: 1, id: `${id}-box`, arms: ARMS.map((name) => `${id}-${name}`), turns,
    outline: [...outer, outer[0]!, ...hole], edges: [...edges, hole], planting: PLANTING,
  });
}
