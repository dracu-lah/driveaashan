/** `junctionSpeed` at every mouth, `ranLine` at a stop, signal, gate or rail line, and `stoppedOnCrossing`. */
import { pathU } from '../../path.ts';
import { RAILS } from '../../town/crossings.ts';
import { crossedMouth } from '../../town/lines.ts';
import { crossed, held, type RuleContext } from '../base.ts';
import type { ParamRule } from '../../types.ts';
import type { RuleStep } from '../family.ts';

/** Stood this far short of a stop line still counts as stopping at it. Our choice. */
const SHORT = 1.5;
/** Faster than this, km/h, one cannot stop at the mouth for what comes into view. Our choice. */
const MOUTH_KMH = 15;
/** Seconds on the rails or the stripes, and half the width of the rails, m. Both ours. */
const STOOD = 2;
const RAIL_HALF = 1.2;
/** The card of a line with a light, unless its rule names one line and so has words of its own. */
const CARDS = { signal: 'town.ran_red', gate: 'town.ran_gate' } as const;

/** What must not be stood on: the stretch the rule names, else the rails of every gate and rail line. */
function stretches(rule: ParamRule, context: RuleContext): [from: number, to: number][] {
  const town = context.town!;
  if (rule.piece && rule.from !== undefined && rule.to !== undefined) {
    return [[pathU(town.path, rule.piece, rule.from), pathU(town.path, rule.piece, rule.to)]];
  }
  return town.lines
    .filter(({ line }) => (line.kind === 'gate' || line.kind === 'rail') && (!rule.line || rule.line === line.id))
    .map(({ u }) => [u + RAILS - RAIL_HALF, u + RAILS + RAIL_HALF]);
}

export const lineRules: RuleStep = (rule, state, context, _span, verdict) => {
  if (rule.type === 'stoppedOnCrossing' && context.town) {
    const front = context.u + context.front;
    const rear = context.u - context.rear;
    const on = context.stopped && stretches(rule, context).some(([from, to]) => front > from && rear < to);
    verdict.broken = held(state, on, rule.hold ?? STOOD, context);
  }
  const front = context.u + context.front;
  const before = context.prevU + context.front;
  if (rule.type === 'junctionSpeed') {
    verdict.broken =
      context.speed > (rule.kmh ?? MOUTH_KMH) / 3.6 && !!context.town && crossedMouth(context.town.path, before, front);
    return;
  }
  if (rule.type !== 'ranLine' || !context.town) return;
  const { lines, crossings } = context.town;
  const stoodAt = (u: number) => context.stopped && front >= u - SHORT && front <= u;
  let waiting = false;
  lines.forEach(({ line, u }, i) => {
    if (line.kind === 'giveWay' || (rule.line && rule.line !== line.id)) return;
    // A gate holds its train back from one who stands over the line, so that may not last.
    const between = line.kind === 'gate' && context.stopped && front > u && context.u - context.rear < u + RAILS &&
      (crossings.stateOf(line.lamp!) ?? 'open') !== 'open';
    waiting ||= between;
    if (stoodAt(u)) state.mark = i + 1;
    const allowed = line.kind === 'stop'
      ? state.mark === i + 1
      : crossings.open(i) || (crossings.turnsLeft(i) && state.mark === i + 1);
    if (crossed(before, front, u) && !allowed) {
      broke(line.kind);
      if (rule.trainText && line.kind === 'rail' && crossings.trainAt(i)) verdict.text = rule.trainText;
    }
  });
  if (held(state, waiting, rule.hold ?? STOOD, context)) broke('gate');

  function broke(kind: string): void {
    verdict.broken = true;
    if (!rule.line && (kind === 'signal' || kind === 'gate')) verdict.text = CARDS[kind];
  }
};
