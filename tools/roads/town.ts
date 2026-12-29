/**
 * The town roads, all made up: two-way arms that stop short of the middle of a
 * junction, one piece for each way through it, the paved box in the middle, and
 * the longer streets. All pieces of one set share one flat frame. No real place:
 * every size and bend is our choice.
 *
 *   node tools/roads/town.ts
 */
import { roundabout } from './townCircle.ts';
import { ARM, bent, chain, corner, MOUTH } from './townCross.ts';
import { ahead, HALF_WIDTH, road, write, type Point, type Pose, type Segment, type Shape } from './townParts.ts';
import { street, type Frontage } from './townStreet.ts';

/** A level piece from a point and a heading, bending at `curve`. */
function piece(id: string, from: Point, heading: number, length: number, curve = 0, turn = false): void {
  road(id, { at: from, heading }, [[length, curve]], { turn });
}

/** A side road from the south ends at a road running west to east. */
function teeJunction(id: string): void {
  const [west, east] = [-Math.PI / 2, Math.PI / 2];
  const quarter = (Math.PI / 2) * MOUTH;
  piece(`${id}-stem`, [0, MOUTH + ARM], 0, ARM);
  piece(`${id}-west`, [-MOUTH, 0], west, ARM);
  piece(`${id}-east`, [MOUTH, 0], east, ARM);
  piece(`${id}-left`, [0, MOUTH], 0, quarter, -1 / MOUTH, true);
  piece(`${id}-right`, [0, MOUTH], 0, quarter, 1 / MOUTH, true);

  // Straight over the box, the way of traffic from the right. No learner drives it in this junction.
  piece(`${id}-through`, [MOUTH, 0], west, 2 * MOUTH, 0, true);

  const far: Point[] = [[-MOUTH, -HALF_WIDTH], [MOUTH, -HALF_WIDTH]];
  const southEast = corner([MOUTH, MOUTH], 0);
  const southWest = corner([-MOUTH, MOUTH], 90);
  write(`${id}-box`, {
    schema: 1,
    id: `${id}-box`,
    arms: ['stem', 'west', 'east'].map((arm) => `${id}-${arm}`),
    turns: ['left', 'right', 'through'].map((turn) => `${id}-${turn}`),
    outline: [...far, ...southEast, ...southWest],
    // Painted edges: every side of the outline that is not the mouth of an arm.
    edges: [far, southEast, southWest],
  });
}
teeJunction('town-t1');

/** Two crossings of equal roads. */
chain('town-x', bent(1), [
  { leave: 'n', onward: bent(-1), side: [bent(1), bent(-1, 200)] },
  { leave: 'n', onward: bent(1, 200), side: [bent(-1), bent(1)] },
]);
street('town-x', [
  ['town-x-stem', ARM, 'walls'], ['town-x1-w', ARM, 'walls'], ['town-x1-e', ARM, 'walls'], ['town-x1-n', ARM, 'walls'],
  ['town-x2-w', ARM, 'walls'], ['town-x2-e', ARM, 'walls'], ['town-x2-n', ARM, 'walls'],
]);

/** Three junctions for lights: straight on, right, straight on. */
chain('town-l', bent(-1), [
  { leave: 'n', onward: bent(1), side: [bent(1), bent(1, 200)] },
  { leave: 'e', onward: bent(-1, 200), side: [bent(-1), bent(1)] },
  { leave: 'n', onward: bent(1), side: [bent(-1), bent(-1, 200)] },
]);
street('town-l', [
  ['town-l-stem', ARM, 'shops'], ['town-l1-n', ARM, 'shops'], ['town-l1-w', ARM, 'walls'], ['town-l1-e', ARM, 'walls'],
  ['town-l2-e', ARM, 'shops'], ['town-l2-w', ARM, 'walls'], ['town-l2-n', ARM, 'walls'],
  ['town-l3-n', ARM, 'shops'], ['town-l3-w', ARM, 'walls'], ['town-l3-e', ARM, 'walls'],
]);

const circle = { south: bent(1), west: bent(-1), north: bent(1, 200), east: bent(-1, 200) };
roundabout('town-o', circle);
street('town-o', ['south', 'west', 'north', 'east', 'south-back'].map((arm): Frontage => [`town-o-${arm}`, ARM, 'shops']));

/** A street on its own, from the origin, heading north. */
function open(id: string, segments: Segment[], shape: Shape, kind: Frontage[2], crossings?: number[]): void {
  road(id, { at: [0, 0], heading: 0 }, segments, shape);
  const length = segments.reduce((sum, [run]) => sum + run, 0);
  street(id, [[id, length, kind, shape.shoulder]], crossings?.map((s) => ({ piece: id, s })));
}

// A market street with room to park on its earth shoulders; stripes at 150 m.
open('town-z-market', [[60], [50, 1 / 220], [90], [40, -1 / 180], [60]], { shoulder: 1 }, 'shops', [150]);

// Long enough to pass a pushcart: a bend, then 220 m straight, then a bend the other way.
open('town-v-straight', [[60], [60, 1 / 160], [220], [50, -1 / 140], [60]], { left: 3.5, right: 3.5, shoulder: 0.5 }, 'walls');

// A narrow road out of town, for the dark.
open('town-n-road', [[60], [40, -1 / 90], [70], [50, 1 / 110], [80], [40, 1 / 80], [40]], { left: 2.75, right: 2.75, shoulder: 0.75 }, 'walls');

/** Two level crossings on straight runs, each with a track across it from the right. */
const RAIL: Segment[] = [[60], [40, 1 / 150], [80], [60, -1 / 130], [80], [40]];
const CROSSINGS = [140, 280];
const RAIL_SHAPE = { left: 2.75, right: 2.75, shoulder: 0.5 };
open('town-r-road', RAIL, RAIL_SHAPE, 'walls', CROSSINGS);
CROSSINGS.forEach((s, i) => {
  // A piece cut off at the crossing gives the place and the heading there.
  const at = poseAt(RAIL, s);
  const across = at.heading - Math.PI / 2;
  road(`town-r-track${i + 1}`, { at: ahead(at.at, across, -100), heading: across }, [[200]], { left: 0.9, right: 0.9, turn: true });
});

function poseAt(segments: Segment[], s: number): Pose {
  let pose: Pose = { at: [0, 0], heading: 0 };
  let left = s;
  for (const [run, curve = 0] of segments) {
    const length = Math.min(run, left);
    const heading = pose.heading + curve * length;
    const chord = curve ? (2 / Math.abs(curve)) * Math.sin(Math.abs(curve * length) / 2) : length;
    pose = { at: ahead(pose.at, (pose.heading + heading) / 2, chord), heading };
    left -= length;
  }
  return pose;
}
