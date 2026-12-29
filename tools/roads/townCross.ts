/** Chains of crossroads: each junction is entered from the arm the one before left by. */
import { ahead, HALF_WIDTH, road, round, write, type Point, type Pose, type Segment } from './townParts.ts';

/** Kerb corners, metres. */
const CORNER = 6;
/** Where an arm ends, from the middle; also the radius of the line of a turn. */
export const MOUTH = HALF_WIDTH + CORNER;
/** Straight runs of the outline of a corner. */
const PARTS = 12;
export const ARM = 80;
const QUARTER = Math.PI / 2;

/** The kerb round a corner: a quarter circle about `centre`, from `start` degrees clockwise of north. */
export function corner(centre: Point, start: number): Point[] {
  return Array.from({ length: PARTS + 1 }, (_, i) => {
    const angle = ((start - (90 * i) / PARTS) * Math.PI) / 180;
    return [round(centre[0] + CORNER * Math.sin(angle)), round(centre[1] - CORNER * Math.cos(angle))];
  });
}

/** Arms in quarter turns clockwise from the one a junction is entered by. */
const ARMS = ['s', 'w', 'n', 'e'] as const;
type Arm = (typeof ARMS)[number];
/** Gentle bends for an arm, starting and ending straight: 80 m. */
export const bent = (way: 1 | -1, radius = 150): Segment[] => [[25], [25, way / radius], [15, -way / radius], [15]];

interface Crossroads {
  /** The arm it is left by, on the chain's main route. */
  leave: Arm;
  /** The arm to the next junction, or the last one. */
  onward: Segment[];
  side: [Segment[], Segment[]];
}

/**
 * Writes `<id>-stem` towards the first junction, then for junction `n` its arms,
 * the twelve ways through and its box. The arm it is left by leads on to the next.
 */
export function chain(id: string, stem: Segment[], junctions: Crossroads[]): void {
  let inbound = `${id}-stem`;
  let end: Pose = road(inbound, { at: [0, 0], heading: 0 }, stem);
  junctions.forEach(({ leave, onward, side }, n) => {
    const name = `${id}${n + 1}`;
    const centre = ahead(end.at, end.heading, MOUTH);
    const out = (arm: Arm): number => end.heading + Math.PI + ARMS.indexOf(arm) * QUARTER;
    const mouth = (arm: Arm): Pose => ({ at: ahead(centre, out(arm), MOUTH), heading: out(arm) });
    const pieces: Partial<Record<Arm, string>> = { s: inbound };
    const sides = [...side];
    let next: Pose = end;
    for (const arm of ARMS.slice(1)) {
      pieces[arm] = `${name}-${arm}`;
      const to = road(`${name}-${arm}`, mouth(arm), arm === leave ? onward : sides.shift()!);
      if (arm === leave) next = to;
    }
    const turns = ARMS.flatMap((from) =>
      ARMS.filter((to) => to !== from).map((to) => {
        const quarters = (ARMS.indexOf(to) - ARMS.indexOf(from) + 4) % 4;
        // Two quarters on is straight ahead, one is a left and three is a right.
        const curve = (quarters - 2) / MOUTH;
        const length = curve ? QUARTER * MOUTH : 2 * MOUTH;
        const piece = `${name}-${from}-${to}`;
        road(piece, { at: mouth(from).at, heading: out(from) + Math.PI }, [[length, curve]], { turn: true });
        return piece;
      }),
    );
    // In the junction's own frame the arm entered by points south.
    const turned = (points: Point[]): Point[] =>
      points.map(([x, z]) => {
        const [sin, cos] = [Math.sin(end.heading), Math.cos(end.heading)];
        return [round(centre[0] + x * cos - z * sin), round(centre[1] + x * sin + z * cos)];
      });
    const corners = [
      corner([MOUTH, -MOUTH], 270), corner([MOUTH, MOUTH], 0),
      corner([-MOUTH, MOUTH], 90), corner([-MOUTH, -MOUTH], 180),
    ].map(turned);
    write(`${name}-box`, {
      schema: 1, id: `${name}-box`, arms: ARMS.map((arm) => pieces[arm]), turns, outline: corners.flat(), edges: corners,
    });
    inbound = pieces[leave]!;
    end = next;
  });
}
