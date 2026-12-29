/** Places: on the road, in the direction the sim reads them, and outside the quiet zones. */
import { createPath, pathU, pointOnPath, widthsOnPath, type Path } from '../../src/sim/path.ts';
import { pieceLength } from '../../src/sim/road/lane.ts';
import type { Condition, Level, Pass, PieceId, PieceRef, Pose, Road, Station } from '../../src/sim/types.ts';
import { activeIn, type Report } from './refs.ts';

type Range = [from: number, to: number];
/** Metres between the end of one path piece and the start of the next. */
const JOIN = 1;

function onRoad(report: Report, roads: Record<PieceId, Road>, field: string, piece: PieceId, ...stations: [string, number][]): boolean {
  const road = roads[piece];
  if (!road) {
    report(`${field}.piece`, `"${piece}" is not in this level; allowed: ${Object.keys(roads).join(', ')}`);
    return false;
  }
  const length = pieceLength(road);
  const off = stations.filter(([, s]) => s < 0 || s > length);
  for (const [name, s] of off) report(`${field}.${name}`, `${s} is off ${piece}; allowed: 0 to ${length}`);
  return off.length === 0;
}

function ordered(report: Report, field: string, from: number, to: number, names = 'from and to'): void {
  if (from >= to) report(field, `${names} must increase, not ${from} then ${to}`);
}

/** Pieces and stations that do not depend on a pass. */
export function checkPlaces(level: Level, roads: Record<PieceId, Road>, report: Report): void {
  for (const id of Object.keys(level.profile)) onRoad(report, roads, `profile.${id}`, id);
  level.blockers.forEach((b, i) => {
    if (onRoad(report, roads, `blockers[${i}]`, b.piece, ['from', b.from], ['to', b.to])) ordered(report, `blockers[${i}].to`, b.from, b.to);
  });
  level.props.forEach((p, i) => onRoad(report, roads, `props[${i}]`, p.piece, ['s', p.s]));
  level.quiet?.forEach((q, i) => {
    if (onRoad(report, roads, `quiet[${i}]`, q.piece, ['from', q.from], ['to', q.to])) ordered(report, `quiet[${i}].to`, q.from, q.to);
  });
  level.rules.forEach((rule, i) => {
    const field = `rules[${i}]`;
    if ('bay' in rule && rule.bay) onRoad(report, roads, `${field}.bay`, rule.bay.piece, ['s', rule.bay.s]);
    if (!('piece' in rule) || !rule.piece) return;
    const stations: [string, number][] = [];
    if (typeof rule.from === 'number') stations.push(['from', rule.from]);
    if (rule.to !== undefined) stations.push(['to', rule.to]);
    onRoad(report, roads, field, rule.piece, ...stations);
  });
}

function pathOf(pass: Pass, roads: Record<PieceId, Road>, field: string, report: Report): Path | undefined {
  if (!pass.path.every((ref, i) => onRoad(report, roads, `${field}.path[${i}]`, ref.piece))) return undefined;
  const path = createPath(roads, pass.path);
  path.pieces.slice(1).forEach((next, i) => {
    const last = path.pieces[i];
    const end = last.rev ? 0 : last.road.x.length - 1;
    const start = next.rev ? next.road.x.length - 1 : 0;
    if (Math.hypot(last.road.x[end] - next.road.x[start], last.road.z[end] - next.road.z[start]) > JOIN) {
      report(`${field}.path[${i + 1}]`, `${next.road.id} does not start where ${last.road.id} ends`);
    }
  });
  return path;
}

/** From a vehicle's place to its front, for the longest car. */
const FRONT = 3;

/** With no sign and no light, one who comes from the learner's right goes first (regulation 9(2)). */
function checkRightOfWay(pass: Pass, roads: Record<PieceId, Road>, path: Path, field: string, report: Report): void {
  const junction = path.pieces.find((p) => p.road.turn);
  if (!junction || pass.lines?.length || pass.lamps?.length) return;
  const at = { x: 0, y: 0, z: 0, heading: 0 };
  const { heading } = pointOnPath(path, junction.start, 0, at);
  pass.variants.forEach((variant, n) =>
    variant.actors.forEach((actor, a) => {
      const track = actor.track !== undefined && pass.tracks?.[actor.track];
      if (!track || actor.order !== 'yields') return;
      const from = pointOnPath(createPath(roads, track), 0, 0, at).heading;
      // Heading left across the learner's way: it came from the right.
      if (Math.sin(from - heading) < -0.5) {
        report(`${field}.variants[${n}].actors[${a}].order`, 'it comes from the right with no sign or light, so it goes first');
      }
    }),
  );
}

export function checkPass(level: Level, roads: Record<PieceId, Road>, index: number, report: Report): void {
  const pass = level.passes[index];
  const field = `passes[${index}]`;
  const path = pathOf(pass, roads, field, report);
  if (!path) return;
  const on = (piece: PieceId) => path.pieces.find((p) => p.road.id === piece);

  /** A station the sim reads in the direction of the path; `rev` must say the same. */
  function place(at: string, station: PieceRef, ...stations: [string, number][]): boolean {
    const piece = on(station.piece);
    if (!piece) {
      report(`${at}.piece`, `${station.piece} is not on the path of pass ${pass.id}; allowed: ${pass.path.map((r) => r.piece).join(', ')}`);
      return false;
    }
    if (!!station.rev !== piece.rev) report(`${at}.rev`, `pass ${pass.id} drives ${station.piece} with rev ${piece.rev}; allowed: ${piece.rev}`);
    return onRoad(report, roads, at, station.piece, ...stations);
  }
  const uOf = (station: Station): number => pathU(path!, station.piece, station.s);
  /** `u` of an original station, as blockers, humps and road quiet zones use. */
  const originalU = (piece: PieceId, s: number): number => {
    const found = on(piece)!;
    return pathU(path, piece, found.rev ? pieceLength(found.road) - s : s);
  };

  const zones: Range[] = [];
  level.quiet?.forEach((q, i) => {
    if (on(q.piece) && place(`quiet[${i}]`, q, ['from', q.from], ['to', q.to])) {
      zones.push([pathU(path, q.piece, q.from), pathU(path, q.piece, q.to)]);
    }
  });
  for (const { road } of path.pieces) {
    if (!road.quiet) continue;
    const ends = [originalU(road.id, road.quiet.from), originalU(road.id, road.quiet.to)];
    zones.push([Math.min(...ends), Math.max(...ends)]);
  }
  const quietAt = (from: number, to = from): boolean => zones.some(([a, b]) => to >= a && from <= b);
  const outside = (at: string, what: string, from: number, to = from) => {
    if (quietAt(from, to)) report(at, `${what} inside a quiet zone; allowed: none there`);
  };

  const restart = (at: string, pose: Pose) => {
    if (!place(at, pose, ['s', pose.s])) return;
    const u = uOf(pose);
    const widths = widthsOnPath(path, u, { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 });
    const left = pass.yard?.piece === pose.piece ? -Infinity : -(widths.left + widths.shoulderLeft);
    const right = widths.right + widths.shoulderRight;
    if (pose.t < left || pose.t > right) report(`${at}.t`, `${pose.t} is off the road; allowed: ${left} to ${right}`);
    if (at !== `${field}.start`) outside(at, 'restart', u);
  };
  restart(`${field}.start`, pass.start);
  restart(`${field}.restart`, pass.restart);
  pass.restarts?.forEach((pose, i) => restart(`${field}.restarts[${i}]`, pose));
  // A restart replays the same light: none stands between `change` and the line.
  pass.lamps?.forEach((lamp, i) => {
    const at = `${field}.lamps[${i}].change`;
    if (!place(at, lamp.change, ['s', lamp.change.s])) return;
    const change = uOf(lamp.change);
    for (const line of pass.lines ?? []) {
      if (line.lamp !== lamp.id || !on(line.at.piece)) continue;
      const stop = uOf(line.at);
      if (change >= stop) report(at, `must be before line ${line.id}`);
      for (const pose of [pass.restart, ...(pass.restarts ?? [])]) {
        const u = on(pose.piece) ? uOf(pose) : NaN;
        if (u + FRONT >= change && u < stop) report(at, `a restart at ${pose.piece} ${pose.s} lies between it and line ${line.id}`);
      }
    }
  });
  if (place(`${field}.end`, pass.end, ['s', pass.end.s]) && on(pass.start.piece) && uOf(pass.end) <= uOf(pass.start)) {
    report(`${field}.end.s`, 'the end must be ahead of the start');
  }
  const { yard, bend } = pass;
  if (yard && place(`${field}.yard`, yard, ['from', yard.from], ['to', yard.to])) ordered(report, `${field}.yard.to`, yard.from, yard.to);
  const { stopIn, parkIn } = pass;
  if (stopIn && place(`${field}.stopIn`, stopIn, ['from', stopIn.from], ['to', stopIn.to])) {
    ordered(report, `${field}.stopIn.to`, stopIn.from, stopIn.to);
  }
  if (parkIn) place(`${field}.parkIn`, parkIn, ['s', parkIn.s]);
  let lineU = NaN;
  if (bend && place(`${field}.bend`, bend, ['line', bend.line], ['exit', bend.exit])) {
    ordered(report, `${field}.bend.exit`, bend.line, bend.exit, 'line and exit');
    lineU = pathU(path, bend.piece, bend.line);
  }

  /** Where a condition fires, NaN if it is not tied to a place. */
  function conditionU(at: string, when: Condition): number {
    if ('at' in when) return place(`${at}.at`, when.at, ['s', when.at.s]) ? uOf(when.at) : NaN;
    const stretch = 'coasting' in when ? when.coasting : 'stopped' in when ? when.front : undefined;
    if (stretch) place(at, stretch, ['from', stretch.from], ['to', stretch.to]);
    if ('crossed' in when) {
      place(`${at}.crossed`, when.crossed, ['s', when.crossed.s]);
      return place(`${at}.judged`, when.judged, ['s', when.judged.s]) ? uOf(when.judged) : NaN;
    }
    if (!('toBend' in when)) return NaN;
    if (!bend) report(`${at}.toBend`, `pass ${pass.id} has no bend, so it never fires`);
    return lineU - when.toBend;
  }
  pass.camera.forEach((cue, i) => {
    const u = conditionU(`${field}.camera[${i}].at`, cue.at);
    if (cue.view === 'reveal') outside(`${field}.camera[${i}]`, 'reveal', u);
  });
  pass.beats.forEach((beat, i) => {
    const u = conditionU(`${field}.beats[${i}].when`, beat.when);
    beat.do.forEach((action, a) => {
      if ('hint' in action) outside(`${field}.beats[${i}].do[${a}].hint`, 'hint', u);
      if ('view' in action && action.view === 'reveal') outside(`${field}.beats[${i}].do[${a}].view`, 'reveal', u);
    });
  });

  pass.variants.forEach((variant, n) =>
    variant.humps?.forEach((hump, h) => {
      const at = `${field}.variants[${n}].humps[${h}]`;
      if (!on(hump.piece)) report(`${at}.piece`, `${hump.piece} is not on the path of pass ${pass.id}`);
      else if (onRoad(report, roads, at, hump.piece, ['s', hump.s])) {
        const ends = [originalU(hump.piece, hump.s), originalU(hump.piece, hump.s + hump.length)];
        outside(at, 'hump', Math.min(...ends), Math.max(...ends));
      }
    }),
  );

  pass.variants.forEach((variant, n) =>
    variant.actors.forEach((actor, a) => {
      const at = `${field}.variants[${n}].actors[${a}]`;
      if (actor.meetAt) {
        if (!bend) report(`${at}.meetAt`, `pass ${pass.id} has no bend`);
        outside(`${at}.meetAt`, 'road user comes into view', lineU - actor.meetAt.playerToBend);
      }
      const parked = actor.parkedAt;
      if (!parked) return;
      // One on a track stands on its own road, which the learner's quiet zones do not reach.
      if (actor.track !== undefined) {
        if (!pass.tracks?.[actor.track]?.some((ref) => ref.piece === parked.piece && !!ref.rev === !!parked.rev)) {
          report(`${at}.parkedAt.piece`, `${parked.piece} is not on track ${actor.track} that way`);
        } else onRoad(report, roads, `${at}.parkedAt`, parked.piece, ['s', parked.s]);
        return;
      }
      const piece = on(parked.piece);
      if (!piece) report(`${at}.parkedAt.piece`, `${parked.piece} is not on the path of pass ${pass.id}`);
      else if (onRoad(report, roads, `${at}.parkedAt`, parked.piece, ['s', parked.s])) {
        const s = !!parked.rev === piece.rev ? parked.s : pieceLength(piece.road) - parked.s;
        outside(`${at}.parkedAt`, 'road user', pathU(path, parked.piece, s));
      }
    }),
  );

  pass.lines?.forEach((line, i) => place(`${field}.lines[${i}].at`, line.at, ['s', line.at.s]));
  checkRightOfWay(pass, roads, path, field, report);

  // Behind the edge nothing is reached: the quiet zone's edge holds the vehicle.
  level.blockers.forEach((b, i) => {
    if (!on(b.piece) || (b.type !== 'vehicle' && b.back > 0)) return;
    const ends = [originalU(b.piece, b.from), originalU(b.piece, b.to)];
    outside(`blockers[${i}]`, 'something to hit', Math.min(...ends), Math.max(...ends));
  });
  for (const { road } of path.pieces) {
    for (const hump of road.humps ?? []) {
      const ends = [originalU(road.id, hump.s), originalU(road.id, hump.s + hump.length)];
      outside(`roads ${road.id}.humps`, 'hump', Math.min(...ends), Math.max(...ends));
    }
  }

  level.rules.forEach((rule, i) => {
    if (!activeIn(rule, pass)) return;
    const at = `rules[${i}]`;
    if (rule.restart && on(rule.restart.piece)) restart(`${at}.restart`, rule.restart);
    if (rule.type === 'tooFast') {
      if (!bend) report(`${at}.from.toBend`, `pass ${pass.id} has no bend; limit "passes" to ones with a bend`);
      outside(`${at}.from`, 'mistake', lineU - rule.from.toBend);
    }
    if ('bay' in rule && rule.bay && on(rule.bay.piece)) outside(`${at}.bay`, 'mistake', pathU(path, rule.bay.piece, rule.bay.s));
    if ('piece' in rule && rule.piece && on(rule.piece) && typeof rule.from === 'number') {
      outside(`${at}.from`, 'mistake', pathU(path, rule.piece, rule.from), pathU(path, rule.piece, rule.to ?? rule.from));
    }
  });
}
