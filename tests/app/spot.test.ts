/** Every clip of "Spot the danger", driven and looked at as the game does it. */
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { checkSpot } from '../../tools/content/spot.ts';
import { replay, type Demos } from '../../src/app/demos.ts';
import { keepBestSpot, openSave } from '../../src/app/save.ts';
import { driveClip, type ClipDrive } from '../../src/app/spot/clip.ts';
import data from '../../content/spot/clips.json';
import { aimClip, CLIP_HORIZON } from '../../src/render/player/clipLens.ts';
import { pointOnPath } from '../../src/sim/path.ts';
import type { Clip, Danger } from '../../src/sim/spot.ts';
import type { ActorType } from '../../src/sim/types.ts';
import { ACTOR_SHAPES, bodySeen } from '../../src/sim/traffic.ts';
import { eyePoint } from '../../src/sim/vehicle/shape.ts';
import { loadLevel } from '../drive/scene.ts';

const clips: Clip[] = data.clips;
/** The two phones, held each way. */
const SHAPES = [[360, 640], [640, 360]] as const;
/** A road user is at least this big on either, pixels: its height, or for a low one its length. */
const SMALLEST = 24;
/** Tallest point of each model, m, near enough. */
const HEIGHT: Record<ActorType, number> = { car: 1.5, scooter: 1.6, auto: 1.75, cycle: 1.7, lorry: 3, bus: 3, walker: 1.7, animal: 0.7, train: 4 };

const demosOf = (level: string): Demos => JSON.parse(readFileSync(`content/demos/${level}.json`, 'utf8')) as Demos;
const drive = (clip: Clip): ClipDrive => {
  const { level, roads } = loadLevel(clip.level);
  return driveClip(clip, level, roads, demosOf(clip.level));
};

/** The road user in a clip's picture on a screen of this shape: its box in pixels, or nothing where a wall hides it. */
function onScreen({ run }: ClipDrive, danger: Danger, [width, height]: readonly [number, number]) {
  const { world, path, progress, blocking } = run;
  const { player, vehicle } = world;
  const actor = world.actors.find((a) => a.id === danger.actor)!;
  const camera = new PerspectiveCamera();
  const bend = pointOnPath(path, progress.u + 12, 0, { x: 0, y: 0, z: 0, heading: 0 }).heading - player.heading;
  aimClip(camera, vehicle, player, 0, Math.atan2(Math.sin(bend), Math.cos(bend)), width, height);
  const { front, rear, width: wide } = ACTOR_SHAPES[actor.type];
  const sin = Math.sin(actor.heading);
  const cos = Math.cos(actor.heading);
  const body = [[-1, front], [1, front], [1, -rear], [-1, -rear]].map(([side, along]) => ({
    x: actor.x + (side! * wide * cos) / 2 + along! * sin,
    z: actor.z + (side! * wide * sin) / 2 - along! * cos,
  }));
  // A cow is drawn far bigger than the footprint of an animal, which is a dog's.
  const tall = actor.id === 'cow' ? 1.4 : HEIGHT[actor.type];
  const corners = body.flatMap(({ x, z }) => [0, tall].map((up) => new Vector3(x, actor.y + up, z).project(camera)));
  const xs = corners.map((at) => ((at.x + 1) / 2) * width);
  const ys = corners.map((at) => ((1 - at.y) / 2) * height);
  const box = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  const eye = eyePoint(player, vehicle, player.y, { x: 0, y: 0, z: 0, heading: 0 });
  return actor.visible && corners.every((at) => at.z < 1) && bodySeen(body, actor.y, blocking, eye) ? box : null;
}

/** A dab of the brake to trim the speed is shorter than this, steps. */
const DAB = 12;

/** The steps at which the recorded driver is braking hard, and means it. */
function hardBraking(clip: Clip): number[] {
  const next = replay(demosOf(clip.level)[`${clip.level}/${clip.pass}/${clip.variant}/small`]!.frames);
  const found: number[] = [];
  let run: number[] = [];
  for (let step = 1, input = next(); input; step++, input = next()) {
    if (input.brake >= 0.5) run.push(step);
    else {
      if (run.length > DAB) found.push(...run);
      run = [];
    }
  }
  return [...found, ...(run.length > DAB ? run : [])];
}

describe('the clips', () => {
  it('pass the content check, which finds a window outside its clip', () => {
    expect(checkSpot()).toEqual([]);
    const bad = structuredClone(data);
    bad.clips[0]!.dangers[0]!.to = 9999;
    expect(checkSpot(bad)).not.toEqual([]);
  });

  describe.each(clips)('$id', (clip) => {
    it.each(clip.dangers)('shows $actor from the start of its window', (danger) => {
      const run = drive(clip);
      run.seek(danger.from);
      const type = run.run.world.actors.find((a) => a.id === danger.actor)!.type;
      for (const [width, height] of SHAPES) {
        const box = onScreen(run, danger, [width, height])!;
        expect(box).not.toBeNull();
        const size = type === 'walker' ? box.bottom - box.top : Math.max(box.bottom - box.top, box.right - box.left);
        expect(size, `size at ${width}x${height}`).toBeGreaterThanOrEqual(SMALLEST);
        // Clear of the edges, the words at the top and the line at the bottom.
        expect((box.left + box.right) / 2, `place across ${width}x${height}`).toBeGreaterThan(width * 0.04);
        expect((box.left + box.right) / 2, `place across ${width}x${height}`).toBeLessThan(width * 0.96);
        expect((box.top + box.bottom) / 2, `place down ${width}x${height}`).toBeGreaterThan(height * (CLIP_HORIZON - 0.15));
        expect((box.top + box.bottom) / 2, `place down ${width}x${height}`).toBeLessThan(height * 0.8);
      }
    });

    it.each(clip.dangers)('ends the window on $actor before the driver brakes hard', (danger) => {
      expect(hardBraking(clip).filter((step) => step >= danger.from && step <= danger.to)).toEqual([]);
    });

    it('hits nobody, and drives the same way every time', () => {
      const [first, second] = [drive(clip), drive(clip)];
      const touched: string[] = [];
      while (first.at < clip.end && first.step()) touched.push(...first.run.world.events.filter((e) => e.type === 'contact').map(() => 'contact'));
      second.seek(clip.end);
      expect(touched).toEqual([]);
      expect(first.at).toBe(clip.end);
      expect(second.run.world.player).toEqual(first.run.world.player);
    });
  });
});

describe('the best round', () => {
  const storage = () => {
    const map = new Map<string, string>();
    return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) } as Storage;
  };
  const round = { early: 3, inTime: 2, late: 1, missed: 4, stray: 1, points: 13 };

  it('is kept on the phone, and a worse one does not replace it', () => {
    const kept = storage();
    const first = openSave(() => kept);
    keepBestSpot(first.data, round);
    keepBestSpot(first.data, { ...round, points: 2 });
    first.save();
    expect(openSave(() => kept).data.spot).toEqual(round);
  });

  it('is simply absent from an older save', () => {
    const kept = storage();
    openSave(() => kept).save();
    const read = openSave(() => kept);
    expect([read.status, read.data.spot]).toEqual(['ok', undefined]);
  });
});
