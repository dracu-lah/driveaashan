/** What the cameras, mirrors and ground must show. */
import { BoxGeometry, Color, Matrix4, Mesh, Raycaster, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCameras, revealed } from '../../src/render/player/cameras.ts';
import { crownOf, inTheWay } from '../../src/render/player/clearLens.ts';
import { createBlobs } from '../../src/render/blobs.ts';
import { buildScenery } from '../../src/render/road/scenery.ts';
import { makeCabin } from '../../src/render/player/cabin.ts';
import { createGreyScene } from '../../src/render/greyScene.ts';
import { MODEL_COLOURS, Parts } from '../../src/render/kit.ts';
import { buildGround } from '../../src/render/road/terrain.ts';
import { DAYLIGHT, GRASS } from '../../src/render/palette.ts';
import { kindGeometry } from '../../src/render/road/plants.ts';
import { ROAD_COLOURS } from '../../src/render/road/roadMesh.ts';
import { pointOnPath } from '../../src/sim/path.ts';
import { sim } from '../drive/scene.ts';

const car = sim().world.vehicle;
const pose = () => ({ ...sim().world.player, x: 0, y: 0, z: 0, heading: 0 });

function reveal(x: number, z: number) {
  const cameras = createCameras(car);
  cameras.resize(16 / 9);
  cameras.setView('reveal', true);
  cameras.setReveal(x, 0, z);
  cameras.update(1 / 60, pose(), 0, 0);
  cameras.camera.updateMatrixWorld();
  return cameras.camera;
}

describe('the reveal camera', () => {
  it.each([12, 40, 80])('keeps the car and a thing %s m ahead in the picture, under the fog', (apart) => {
    const camera = reveal(0, -apart);
    expect(camera.position.distanceTo(new Vector3(0, 0, -apart / 2))).toBeLessThan(DAYLIGHT.fog.far / 2);
    for (const z of [0, -apart]) {
      const seen = new Vector3(0, 0, z).project(camera);
      expect(Math.abs(seen.x)).toBeLessThan(1);
      expect(Math.abs(seen.y)).toBeLessThan(1);
    }
  });

  it('keeps the way of travel up: a thing passed lies below the car', () => {
    for (const z of [-12, 12]) {
      const camera = reveal(0, z);
      const [car, thing] = [0, z].map((at) => new Vector3(0, 0, at).project(camera).y);
      expect(thing! > car!).toBe(z < 0);
    }
  });

  it('frames no road user that is far from a mistake', () => {
    const near = { x: 0, z: -15 }, far = { x: 0, z: -200 };
    expect(revealed({ x: 0, z: 0 }, [far], false)).toBeNull();
    expect(revealed({ x: 0, z: 0 }, [far, near], false)).toBe(near);
    expect(revealed({ x: 0, z: 0 }, [{ x: 0, z: -60 }], true)).not.toBeNull();
    expect(revealed({ x: 0, z: 0 }, [far], true)).toBeNull();
    // What was hit is at hand; a line or an edge has nobody to ring.
    const hit = { x: 0, z: -8 };
    expect(revealed({ x: 0, z: 0 }, [hit], false, 'contact')).toBe(hit);
    expect(revealed({ x: 0, z: 0 }, [near], false, 'contact')).toBeNull();
    expect(revealed({ x: 0, z: 0 }, [hit], false, 'ranLine')).toBeNull();
  });
});

describe('the windscreen post', () => {
  it('takes under 6% of the width of the seat view', () => {
    const cameras = createCameras(car);
    cameras.resize(16 / 9);
    cameras.setView('driver', true);
    cameras.update(1 / 60, pose(), 0, 0);
    cameras.camera.updateMatrixWorld();
    const cabin = makeCabin(car.id as 'small');
    cabin.updateMatrixWorld(true);
    const frame = cabin.getObjectByName('frame')!;
    const ray = new Raycaster();
    const across = 1000;
    let hit = 0;
    for (let i = 0; i < across / 2; i++) {
      ray.setFromCamera(new Vector2((i + 0.5) / (across / 2), 0.45), cameras.camera);
      if (ray.intersectObject(frame).length) hit++;
    }
    expect(hit).toBeGreaterThan(0);
    expect(hit / across).toBeLessThan(0.06);
  });
});

describe('a cabin glass with no camera in it', () => {
  it('shows sky, grass and road', () => {
    const cabin = makeCabin(car.id as 'small');
    const glass = (cabin.userData.mirrors as Record<string, Mesh>).right!;
    const colour = glass.geometry.getAttribute('color');
    const found = new Set<number>();
    const c = new Color();
    for (let i = 0; i < (colour?.count ?? 0); i++) found.add(c.setRGB(colour.getX(i), colour.getY(i), colour.getZ(i)).getHex());
    expect([...found].sort()).toEqual([DAYLIGHT.sky, GRASS.deep, ROAD_COLOURS.asphalt].sort());
  });
});

describe('the road behind a start', () => {
  it('runs on, level and with no grass over it', () => {
    const run = sim();
    const { world, path } = run;
    const grey = createGreyScene({ path, outlines: [], vehicle: world.vehicle, actors: [] });
    // With the ground the scenery lays, which must stay under the road.
    const { road } = path.pieces[0]!;
    const ground = new Parts();
    buildGround(ground, road, 0, Math.min(100, road.length));
    grey.scene.add(ground.mesh('ground'));
    grey.scene.updateMatrixWorld(true);
    // The road and the ground: not the car, its cabin or the sky.
    const solid = grey.scene.children.filter((o) => o.name === 'leadIn' || o.name === 'ground' || o.name === 'solids' || o.name.includes(':'));
    const at = { x: 0, y: 0, z: 0, heading: 0 };
    const ray = new Raycaster();
    const grass = new Color(GRASS.mid);
    for (const back of [0.5, 5, 12, 20]) {
      for (const across of [-1.8, 0, 1.8]) {
        pointOnPath(path, 0, across, at);
        const x = at.x - back * Math.sin(at.heading), z = at.z + back * Math.cos(at.heading);
        ray.set(new Vector3(x, at.y + 30, z), new Vector3(0, -1, 0));
        const [hit] = ray.intersectObjects(solid, true);
        const where = `${back} m behind, ${across} m across`;
        expect(hit, where).toBeDefined();
        expect(Math.abs(hit!.point.y - at.y), where).toBeLessThan(0.15);
        const colour = (hit!.object as Mesh).geometry.getAttribute('color');
        expect(Math.abs(colour.getY(hit!.face!.a) - grass.g), where).toBeGreaterThan(0.1);
      }
    }
  });
});

describe('the edge of the ground', () => {
  it('is the colour of the plain floor around it', () => {
    const { path } = sim();
    const { road } = path.pieces[0]!;
    const parts = new Parts();
    buildGround(parts, road, 0, road.length);
    const geometry = parts.mesh('ground').geometry;
    const position = geometry.getAttribute('position');
    const colour = geometry.getAttribute('color');
    // Triangle sides that only one triangle has are the rim of the ground.
    const sides = new Map<string, [number, number][]>();
    const key = (i: number) => `${position.getX(i).toFixed(1)},${position.getZ(i).toFixed(1)}`;
    const index = geometry.index!;
    for (let i = 0; i < index.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = index.getX(i + k), b = index.getX(i + ((k + 1) % 3));
        const name = [key(a), key(b)].sort().join();
        sides.set(name, [...(sides.get(name) ?? []), [a, b]]);
      }
    }
    const floor = new Color(MODEL_COLOURS.grass);
    const far = new Vector2();
    let checked = 0;
    let worst = 0;
    for (const uses of sides.values()) {
      if (uses.length !== 1) continue;
      for (const i of uses[0]!) {
        far.set(position.getX(i), position.getZ(i));
        const clear = road.x.every((x, j) => far.distanceTo(new Vector2(x, road.z[j]!)) > 30);
        if (!clear) continue;
        checked++;
        worst = Math.max(worst, Math.abs(colour.getX(i) - floor.r), Math.abs(colour.getY(i) - floor.g), Math.abs(colour.getZ(i) - floor.b));
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(worst).toBeLessThan(0.02);
  });
});

describe('a palm the camera is in, or has between it and the car', () => {
  const crown = crownOf(kindGeometry('coconutA'), new Matrix4())!;
  const car = { x: 0, y: 0, z: -10 };
  it('is out of the picture', () => {
    expect(inTheWay(crown, new Vector3(1, crown.at.y, 1), { x: 30, y: 0, z: 30 })).toBe(true);
    // Halfway along the line from a high camera down to the car.
    expect(inTheWay(crown, new Vector3(0, 2 * crown.at.y - 1, 10), car)).toBe(true);
  });
  it('stays when it is off to one side', () => {
    expect(inTheWay(crown, new Vector3(30, crown.at.y, 0), { x: 30, y: 0, z: -10 })).toBe(false);
  });
});

const hue = (hex: number) => new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace).h;

describe('depth on the ground', () => {
  it.each(['coconutA', 'bushA', 'grove', 'areca'] as const)('%s is a cooler green than the grass it stands on', (kind) => {
    const colour = kindGeometry(kind).getAttribute('color');
    const leaves = { r: 0, g: 0, b: 0 };
    for (let i = 0; i < colour.count; i++) {
      // Trunks are not leaves.
      if (colour.getY(i) <= colour.getX(i)) continue;
      leaves.r += colour.getX(i);
      leaves.g += colour.getY(i);
      leaves.b += colour.getZ(i);
    }
    const mean = new Color(leaves.r, leaves.g, leaves.b).multiplyScalar(1 / Math.max(leaves.r, leaves.g));
    expect(mean.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace).h - hue(GRASS.mid)).toBeGreaterThan(0.06);
  });

  it('a car has shade past its body', () => {
    const car = new Mesh(new BoxGeometry(2, 1, 4));
    const { geometry } = createBlobs([car]).mesh;
    const position = geometry.getAttribute('position');
    const colour = geometry.getAttribute('color');
    const out = Array.from({ length: position.count }, (_, i) => [Math.hypot(position.getX(i), position.getZ(i)), colour.getW(i)] as const);
    expect(out.some(([r, alpha]) => r > 0.6 && r < 0.9 && alpha > 0.35)).toBe(true);
    expect(out.filter(([r]) => r > 0.99).every(([, alpha]) => alpha === 0)).toBe(true);
  });

  it('a house has shade round its foot', () => {
    const run = sim();
    const { road } = run.path.pieces[0]!;
    const shaded = (houses: { s: number; side: 'left'; kind: 'tiled' }[]) => {
      const group = buildScenery(road, 0, Math.min(100, road.length), { seed: 1, houses, clear: [{ from: 0, to: road.length, side: 'left' }] });
      const colour = (group.children[0] as Mesh).geometry.getAttribute('color');
      const shade = new Color(GRASS.shade);
      let found = 0;
      const c = new Color();
      for (let i = 0; i < colour.count; i++) {
        c.setRGB(colour.getX(i), colour.getY(i), colour.getZ(i));
        if (Math.abs(c.r - shade.r) + Math.abs(c.g - shade.g) + Math.abs(c.b - shade.b) < 0.08) found++;
      }
      return found;
    };
    expect(shaded([{ s: 40, side: 'left', kind: 'tiled' }])).toBeGreaterThan(shaded([]));
  });
});

describe('the tilted view and a named road user ahead', () => {
  const frame = (subject: number | null, still = false) => {
    const cameras = createCameras(car, still);
    cameras.setStill(still);
    cameras.resize(16 / 9);
    cameras.setSubject(subject === null ? null : { x: 0, z: -subject });
    for (let i = 0; i < 300; i++) cameras.update(1 / 30, pose(), 0, 0);
    cameras.camera.updateMatrixWorld();
    const at = (x: number, y: number, z: number) => new Vector3(x, y, z).project(cameras.camera);
    return { car: at(0, 0, 0), width: at(0.8, 0, 0).x, tall: at(0, 1.7, -30).y - at(0, 0, -30).y };
  };

  it('shows it larger, with the own car where and as big as it was', () => {
    const plain = frame(null), near = frame(30);
    // 17 px of 360 before, 24 wanted.
    expect(near.tall / plain.tall).toBeGreaterThan(24 / 17);
    expect(near.car.y).toBeCloseTo(plain.car.y, 2);
    expect(near.width).toBeCloseTo(plain.width, 2);
  });

  it('comes less close with reduced motion, and not at all for one beside the car', () => {
    expect(frame(30, true).tall).toBeLessThan(frame(30).tall);
    expect(frame(4).tall).toBeCloseTo(frame(null).tall, 5);
  });
});
