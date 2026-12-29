/** Names that must point at something: pieces, passes, road users, vehicles, rules. */
import type { Level, Pass, Rule } from '../../src/sim/types.ts';
import { NEEDS_APPROVAL } from '../../src/sim/rules/index.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';

/** What one town pass may hold: the recorder keeps no more. The long trip has more, far apart. */
const MOST = { actors: 8, lamps: 8, tracks: 4 };

export type Report = (field: string, problem: string) => void;

export const activeIn = (rule: Rule, pass: Pass): boolean => !rule.passes || rule.passes.includes(pass.id);

const actorIds = (passes: Pass[]): Set<string> =>
  new Set(passes.flatMap((p) => p.variants.flatMap((variant) => variant.actors.map((a) => a.id))));

function known(report: Report, field: string, name: string, allowed: Iterable<string>, what: string): void {
  const names = [...allowed];
  if (!names.includes(name)) report(field, `no ${what} "${name}"; allowed: ${names.join(', ') || 'none'}`);
}

function unique(report: Report, field: string, ids: string[]): void {
  ids.forEach((id, i) => {
    if (ids.indexOf(id) !== i) report(`${field}[${i}].id`, `"${id}" is used twice`);
  });
}

export function checkRefs(level: Level, report: Report): void {
  const vehicles = Object.keys(VEHICLES);
  known(report, 'defaults.vehicle', level.defaults.vehicle, vehicles, 'vehicle');
  level.vehicles?.forEach((id, i) => known(report, `vehicles[${i}]`, id, vehicles, 'vehicle'));

  const passIds = level.passes.map((p) => p.id);
  const passesNamed = (field: string, names: string[] | undefined) =>
    names?.forEach((name, i) => known(report, `${field}[${i}]`, name, passIds, 'pass'));
  unique(report, 'passes', passIds);
  unique(report, 'blockers', level.blockers.map((b) => b.id));
  unique(report, 'props', level.props.map((p) => p.id));
  passesNamed('stars.safe.passes', level.stars.safe.passes);
  level.props.forEach((prop, i) => passesNamed(`props[${i}].passes`, prop.passes));

  level.passes.forEach((pass, p) => {
    const field = `passes[${p}]`;
    unique(report, `${field}.variants`, pass.variants.map((variant) => variant.id));
    const actors = actorIds([pass]);
    const tracks = Object.keys(pass.tracks ?? {});
    const lamps = (pass.lamps ?? []).map((lamp) => lamp.id);
    const lampNamed = (at: string, name: string | undefined) =>
      name !== undefined && known(report, `${field}.${at}`, name, lamps, 'lamp in this pass');
    unique(report, `${field}.lines`, (pass.lines ?? []).map((l) => l.id));
    unique(report, `${field}.lamps`, lamps);
    if (tracks.length > MOST.tracks) report(`${field}.tracks`, `at most ${MOST.tracks}`);
    if (lamps.length > MOST.lamps) report(`${field}.lamps`, `at most ${MOST.lamps}`);
    for (const [name, pieces] of Object.entries(pass.tracks ?? {})) {
      pieces.forEach(({ piece }, i) => known(report, `${field}.tracks.${name}[${i}].piece`, piece, level.roads, 'road of this level'));
    }
    pass.lines?.forEach((line, i) => lampNamed(`lines[${i}].lamp`, line.lamp));
    for (const [way, name] of Object.entries(pass.next ?? {})) known(report, `${field}.next.${way}`, name, passIds, 'pass');
    const actor = (at: string, name: string) => known(report, `${field}.${at}`, name, actors, 'road user in this pass');
    pass.beats.forEach((beat, b) => {
      if (beat.chain && b === 0) report(`${field}.beats[0].chain`, 'the first beat has none before it, so it never fires');
      const { when } = beat;
      if ('seen' in when) actor(`beats[${b}].when.seen`, when.seen);
      if ('bothStopped' in when) actor(`beats[${b}].when.bothStopped`, when.bothStopped);
      if ('clearOf' in when) actor(`beats[${b}].when.clearOf`, when.clearOf);
      beat.do.forEach((action, a) => {
        if ('send' in action) actor(`beats[${b}].do[${a}].send`, action.send);
        if ('cue' in action && action.cue === 'stopStrip' && !pass.prompted) {
          report(`${field}.beats[${b}].do[${a}].cue`, 'a slow-enough cue is allowed only in a prompted pass; allowed: off');
        }
      });
    });
    pass.variants.forEach((variant, n) => {
      if (level.boxes && variant.actors.length > MOST.actors) report(`${field}.variants[${n}].actors`, `at most ${MOST.actors}`);
      variant.actors.forEach((spec, a) => {
        const at = `${field}.variants[${n}].actors[${a}]`;
        if (spec.heading === 'crossing' && !spec.parkedAt) report(`${at}.parkedAt`, 'a crossing road user needs it');
        if (spec.track !== undefined) known(report, `${at}.track`, spec.track, tracks, 'track in this pass');
        lampNamed(`variants[${n}].actors[${a}].lamp`, spec.lamp);
      });
    });
  });

  level.rules.forEach((rule, i) => {
    const field = `rules[${i}]`;
    passesNamed(`${field}.passes`, rule.passes);
    const actors = actorIds(level.passes.filter((p) => activeIn(rule, p)));
    const name = rule.type === 'wentFirst' ? rule.before : rule.type === 'swerve' ? rule.ofSeeing : 'actor' in rule ? rule.actor : undefined;
    const key = rule.type === 'wentFirst' ? 'before' : rule.type === 'swerve' ? 'ofSeeing' : 'actor';
    if (name !== undefined) known(report, `${field}.${key}`, name, actors, 'road user in its passes');
    if ('line' in rule && rule.line !== undefined) {
      const lines = level.passes.filter((p) => activeIn(rule, p)).flatMap((p) => (p.lines ?? []).map((l) => l.id));
      known(report, `${field}.line`, rule.line, lines, 'line in its passes');
    }
    if (rule.then === 'rewind' && NEEDS_APPROVAL.has(rule.type) && !rule.approvedBy) {
      report(`${field}.then`, `${rule.type} has no source; allowed without "approvedBy": "instructor": note, mention`);
    }
  });

  level.stars.careful.forEach((habit, i) => {
    const field = `stars.careful[${i}]`;
    if (habit.needs) known(report, `${field}.needs`, habit.needs, level.rules.map((r) => r.type), 'rule in this level');
    if (habit.type === 'stoppedForActor') known(report, `${field}.actor`, habit.actor, actorIds(level.passes), 'road user');
  });
}
