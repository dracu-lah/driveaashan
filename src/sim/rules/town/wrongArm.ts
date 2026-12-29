/** `wrongArm`: the vehicle stands on a road of the junction that is not its own. Going back costs nothing. */
import { pointOnPath, type PathPoint } from '../../path.ts';
import { inOutline, junctionsOn } from '../../town/box.ts';
import type { Junction } from '../../types.ts';
import type { RuleStep } from '../family.ts';

/** Metres past the box, and from the learner's own line: more than a lane, so a wide turn is no wrong road. */
const PAST = 4;
const OFF_PATH = 4.5;

const at: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };

/** Every point within `distance` of the box counts as the box. */
function near({ outline }: Junction, x: number, z: number, distance: number): boolean {
  if (inOutline(outline, x, z)) return true;
  return outline.some(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length]!;
    const along = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
    return Math.hypot(x - ax - along * (bx - ax), z - az - along * (bz - az)) <= distance;
  });
}

export const wrongArmRules: RuleStep = (rule, _state, context, _span, verdict) => {
  if (rule.type !== 'wrongArm') return;
  const { town, x, z, u } = context;
  pointOnPath(town.path, u, 0, at);
  if (Math.hypot(x - at.x, z - at.z) <= OFF_PATH || !town.paving.covers(x, z)) return;
  if (junctionsOn(town.path).some((junction) => near(junction, x, z, rule.distance ?? PAST))) return;
  verdict.broken = true;
  verdict.free = true;
};
