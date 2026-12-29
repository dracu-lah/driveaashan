/**
 * A friend's way, gone along by distance: the path
 * knows nothing of time, so everything here moves by metres or by share of the
 * whole. While driving, the outline stays a little ahead of the distance the
 * player has gone: it moves when they move and waits when they wait. It only
 * reads the player's place.
 */
import { MAX_POINTS } from '../friends/link.ts';
import { worldPose, type CarPose, type PathPoint } from '../friends/path.ts';
import { createFriendCar, type GroundPose } from '../render/traffic/friendCar.ts';
import { bayFrame } from '../render/road/groundsMesh.ts';
import type { PlacedBay } from '../sim/bay.ts';
import { findStation, type LaneStation } from '../sim/road/lane.ts';
import { heightAt } from '../sim/road/surface.ts';
import type { Vehicle } from '../sim/types.ts';
import { frontReach } from '../sim/vehicle/shape.ts';
import { Group, type Object3D } from 'three';
import type { Game } from './game.ts';

/** Metres of ground between the player's car and the outline: any nearer and the car hides it. */
export const GAP = 2;
const SPACING = 0.25;
/** A step this long is a restart, not driving. */
const JUMP = 1.5;
/** Outlines in the still picture, and pieces of each of its wheel lines. */
const STILL_CARS = 3;
const STILL_PIECES = 90;

export interface Track {
  /** Metres from end to end. */
  length: number;
  /** The pose `way` metres along, held at the ends. */
  at(way: number): GroundPose;
}

export function trackOf(poses: readonly GroundPose[]): Track {
  const good = poses.slice(0, MAX_POINTS).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.heading));
  const ways = [0];
  for (let i = 1; i < good.length; i++) ways.push(ways[i - 1]! + Math.hypot(good[i]!.x - good[i - 1]!.x, good[i]!.z - good[i - 1]!.z));
  const length = ways.at(-1)!;
  return {
    length,
    at(way) {
      const wanted = Math.min(length, Math.max(0, way));
      let i = 1;
      while (i < good.length - 1 && ways[i]! < wanted) i++;
      const a = good[i - 1] ?? good[0] ?? { x: 0, z: 0, heading: 0 };
      const b = good[i] ?? a;
      const share = (wanted - ways[i - 1]!) / (ways[i]! - ways[i - 1]!) || 0;
      const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
      return { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share, heading: a.heading + turn * share };
    },
  };
}

export interface Picture {
  cars: GroundPose[];
  along: GroundPose[];
}

/** What to draw as the player goes. With `still` (reduced motion) it never changes. */
export function createFollower(track: Track, still: boolean, ahead: number) {
  let gone = 0;
  let last: { x: number; z: number } | undefined;
  const fixed: Picture | undefined = still
    ? {
        cars: Array.from({ length: STILL_CARS }, (_, i) => track.at((track.length * (i + 1)) / STILL_CARS)),
        along: Array.from({ length: STILL_PIECES + 1 }, (_, i) => track.at((track.length * i) / STILL_PIECES)),
      }
    : undefined;
  return ({ x, z }: { x: number; z: number }): Picture => {
    if (fixed) return fixed;
    const step = last ? Math.hypot(x - last.x, z - last.z) : 0;
    gone = step > JUMP ? 0 : gone + step;
    last = { x, z };
    const to = Math.min(track.length, gone + ahead);
    const along: GroundPose[] = [];
    for (let way = gone; way < to; way += SPACING) along.push(track.at(way));
    along.push(track.at(to));
    return { cars: [track.at(to)], along };
  };
}

/** What a friend card draws on the ground of the try just begun. Returns what takes it away again. */
export function showGuides(game: Game, bay: PlacedBay | undefined, points: PathPoint[] | undefined, vehicle: Vehicle): () => void {
  const guides = new Group();
  const { player, roads } = game.session.run.world;
  if (bay) {
    const road = roads[player.piece]!;
    const station = findStation(road, bay.x, bay.z, !!player.rev, -1, { index: 0, s: 0, t: 0 });
    guides.add(bayFrame(bay, heightAt(road, station.s, station.t, !!player.rev)));
  }
  const follower = points && followPath(game, points, vehicle);
  if (follower) guides.add(follower.mesh);
  game.stage.show(guides);
  return () => {
    game.stage.show(null);
    follower?.dispose();
  };
}

/** A friend's way, moved along as the player goes. */
function followPath(game: Game, points: PathPoint[], vehicle: Vehicle): { mesh: Object3D; dispose(): void } {
  const session = game.session;
  const { player } = session.run.world;
  const start: CarPose = { x: player.x, z: player.z, heading: player.heading };
  const car = createFriendCar(vehicle);
  const follow = createFollower(trackOf(points.map((p) => worldPose(p, start))), game.ui.reduced, frontReach(vehicle) + vehicle.rearOverhang + GAP);
  const station: LaneStation = { index: 0, s: 0, t: 0 };
  let drawn: Picture | undefined;
  const draw = (): void => {
    const { player: now, roads } = session.run.world;
    const picture = follow(now);
    if (picture === drawn) return;
    drawn = picture;
    const road = roads[now.piece]!;
    car.draw(picture.cars, picture.along, (x, z) => {
      // The whole piece: points far ahead of the player can leave a hinted search walking to and fro.
      findStation(road, x, z, !!now.rev, -1, station);
      return heightAt(road, station.s, station.t, !!now.rev);
    });
  };
  const step = session.step;
  session.step = () => {
    step();
    draw();
  };
  draw();
  return car;
}
