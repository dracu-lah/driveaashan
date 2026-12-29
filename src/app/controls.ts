/**
 * Which controls a level puts on screen, read from its data: the driving ones,
 * and whatever its beats, rules and stars speak of.
 */
import type { Gearbox, Level, LookTarget } from '../sim/types.ts';
import type { ControlId } from '../ui/index.ts';

const BASE: ControlId[] = ['steer', 'brake', 'accelerator', 'pause'];
/** Shown from the first time the lesson points at it. */
export const LATER: ControlId[] = ['horn', 'roadMirror'];

const LOOKS: Partial<Record<LookTarget, ControlId>> = {
  leftMirror: 'leftMirror',
  insideMirror: 'insideMirror',
  rightMirror: 'rightMirror',
  roadMirror: 'roadMirror',
  leftShoulder: 'lookLeft',
  rightShoulder: 'lookRight',
  rear: 'lookLeft',
};
const SIGNALS: ControlId[] = ['signalLeft', 'signalRight'];

/** The controls of the level: those shown from the start, and those that appear when pointed at. */
export function levelControls(level: Level, gearbox: Gearbox): { now: ControlId[]; later: ControlId[] } {
  const found = new Set<ControlId>(BASE);
  if (gearbox === 'manual') found.add('clutch').add('gearKnob');
  const glowed = new Set<string>();
  const add = (ids: (ControlId | undefined)[]) => ids.forEach((id) => id && found.add(id));
  const beats = level.passes.flatMap((p) => p.beats);
  for (const { when, do: actions } of beats) {
    if ('look' in when) add([LOOKS[when.look]]);
    if ('signalled' in when) add(SIGNALS);
    if ('handbrake' in when) add(['handbrake']);
    if ('selector' in when) add(['gear']);
    for (const action of actions) if ('glow' in action) glowed.add(action.glow);
  }
  for (const item of [...level.rules, ...level.stars.careful]) {
    if ('looks' in item) add((item.looks as LookTarget[]).map((look) => LOOKS[look]));
    if (/horn/i.test(item.type)) add(['horn']);
    if (/signal/i.test(item.type)) add(SIGNALS);
    if (/revers/i.test(item.type)) add(['gear', 'lookLeft', 'lookRight']);
    if (/shoulder/i.test(item.type)) add(['lookRight']);
  }
  if (level.passes.some((p) => p.endOnHandbrake)) add(['handbrake']);
  // At a junction, with a line or with traffic of its own, the driver looks both ways.
  if (level.passes.some((p) => p.tracks || p.lines?.some((l) => l.kind === 'stop' || l.kind === 'giveWay'))) add(['lookLeft', 'lookRight']);
  // Rails with no gate: stand on the handbrake and look both ways up the line.
  if (level.passes.some((p) => p.lines?.some((l) => l.kind === 'rail'))) add(['handbrake', 'lookLeft', 'lookRight']);
  if (glowed.has('signal')) add(SIGNALS);
  if (glowed.has('look')) add(['lookLeft', 'lookRight']);
  if (glowed.has('gear')) add(['gear']);
  if (glowed.has('handbrake')) add(['handbrake']);
  // Autos, buses and lorries signal before pulling over and before moving off.
  if (['auto', 'bus', 'lorry'].includes(level.defaults.vehicle)) add(SIGNALS);
  // A town or a parking ground may always need backing out of.
  if (/^(town|park)\./.test(level.id)) add(['gear']);
  // A manual's knob has every gear.
  if (gearbox === 'manual') found.delete('gear');
  const later = LATER.filter((id) => glowed.has(id === 'roadMirror' ? 'mirror' : id));
  // The mirror on its post is there to be used wherever the road has one.
  if (level.props.some((p) => p.type === 'roadMirror') && !later.includes('roadMirror')) later.push('roadMirror');
  return { now: [...found].filter((id) => !later.includes(id)), later };
}
