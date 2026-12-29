/**
 * The night picture of a town pass: fog that ends where the beam does, the beam on
 * the road, the lamps of other road users, lit windows and glare. The dark sky and
 * the low daylight are `sky.ts`'s. How far is seen comes from `sim/town/light.ts`.
 * Basic materials with vertex colours only, so no new kind of shader.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, type Fog, type HemisphereLight, type Light,
  Mesh, MeshBasicMaterial, type Object3D, RingGeometry, type Scene, Vector3,
} from 'three';
import { aheadOfPlayer, BEAM, beamReach, dazzles, hasLamps } from '../../sim/town/light.ts';
import type { Town } from '../../sim/town/town.ts';
import { frontReach } from '../../sim/vehicle/shape.ts';
import type { ActorState, Outline, PlayerState } from '../../sim/types.ts';
import { DAYLIGHT } from '../palette.ts';
import { NIGHT } from '../road/sky.ts';

/** Fog, as shares of the reach: a thing at the reach itself keeps two thirds of its colour. */
const NEAR = 0.7;
const FAR = 1.6;
/** Road users whose lamps can be drawn at once. */
const MOST = 10;
const LAMP = { height: 0.75, white: 0xfff3cf, red: 0xff3b2f, window: 0xffc766 };

type Point = readonly [number, number, number];

/** Writes one quad, wound to be seen from the side its corners turn left on. */
function quad(into: Float32Array, at: number, a: Point, b: Point, c: Point, d: Point): void {
  [a, b, c, a, c, d].forEach((p, i) => into.set(p, at + i * 3));
}

/** Metres of wall from one lit window to the next. */
const EVERY = 4;

/** Small lit windows high on the walls of each building, one every few metres round it. */
function windows(outlines: readonly Outline[]): [Point, Point, Point, Point][] {
  return outlines.filter((o) => o.type === 'building').flatMap(({ points, bottom, top }) => {
    const mx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
    const mz = points.reduce((sum, p) => sum + p.z, 0) / points.length;
    const low = bottom + (top - bottom) * 0.4, high = bottom + (top - bottom) * 0.65;
    const found: [Point, Point, Point, Point][] = [];
    // A side is drawn in short pieces, so the count runs on from one to the next.
    let next = EVERY / 2;
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]!;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      for (; next < length; next += EVERY) {
        let [nx, nz] = [(b.z - a.z) / length, -(b.x - a.x) / length];
        if (nx * ((a.x + b.x) / 2 - mx) + nz * ((a.z + b.z) / 2 - mz) < 0) [nx, nz] = [-nx, -nz];
        // Along the wall, to the right of someone who faces it.
        const [dx, dz] = [nz * 0.35, -nx * 0.35];
        const x = a.x + ((b.x - a.x) * next) / length + nx * 0.05;
        const z = a.z + ((b.z - a.z) * next) / length + nz * 0.05;
        found.push([[x - dx, low, z - dz], [x + dx, low, z + dz], [x + dx, high, z + dz], [x - dx, high, z - dz]]);
      }
      next -= length;
    });
    return found;
  });
}

/** The pale shape on the road, one metre long; `scale.z` stretches it to the reach. */
function beamShape(): BufferGeometry {
  const along: [number, number, number][] = [[0, 1, 0.75], [0.3, 2.2, 1], [0.65, 3.2, 0.6], [1, 3.8, 0]];
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const pale = new Color(0x5c5640);
  along.forEach(([z, half, light], row) => {
    [-1, -0.55, 0, 0.55, 1].forEach((x, k) => {
      position.push(x * half, 0, -z);
      const share = light * (1 - x * x);
      colour.push(pale.r * share, pale.g * share, pale.b * share);
      if (!row || !k) return;
      const at = row * 5 + k, back = at - 5;
      index.push(back - 1, back, at, back - 1, at, at - 1);
    });
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colour), 3));
  g.setIndex(index);
  return g;
}

/** How bright the glare is at each share of its radius: a white heart in a wide, faint veil with no edge. */
const VEIL: readonly [number, number][] = [[0, 1], [0.05, 0.95], [0.12, 0.45], [0.22, 0.17], [0.38, 0.06], [0.62, 0.015], [1, 0]];
/** Its radius as a share of the distance, so that a far lamp dazzles as well as a near one, metres at least and at most. */
const GLARE = { share: 0.22, least: 2.5, most: 12 };

function glareShape(): BufferGeometry {
  const g = new RingGeometry(0.001, 1, 28, VEIL.length - 1);
  const position = g.getAttribute('position');
  const colour = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const [radius, light] = VEIL[Math.floor(i / 29)]!;
    const angle = (2 * Math.PI * (i % 29)) / 28;
    position.setXY(i, radius * Math.cos(angle), radius * Math.sin(angle));
    colour.set([light, 0.95 * light, 0.8 * light], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(colour, 3));
  return g;
}

const glow = () => new MeshBasicMaterial({
  vertexColors: true, fog: false, transparent: true, blending: AdditiveBlending, depthWrite: false,
});

export interface Night {
  /** For the mirror layer. */
  objects: Object3D[];
  update(player: PlayerState, states: readonly ActorState[], dt: number, revealAll: boolean, bright: boolean): void;
}

export function createNight(town: Town, scene: Scene, lights: Light[]): Night {
  if (town.world.light !== 'night') return { objects: [], update: () => {} };
  const [sky, sun] = lights as [HemisphereLight, Light];
  const fog = scene.fog as Fog;
  const dome = scene.getObjectByName('sky') as Mesh;

  const eye = new Vector3();
  let shown: number = BEAM.dip;
  // The dome is drawn first, so the fog is set for whichever camera draws: it
  // starts at the driver, however far behind the car the camera stands.
  const follow = dome.onBeforeRender;
  dome.onBeforeRender = (...args) => {
    follow.apply(dome, args);
    const back = args[2].position.distanceTo(eye);
    fog.near = back + shown * NEAR;
    fog.far = back + shown * FAR;
  };

  const lit = windows(town.world.outlines);
  const first = lit.length * 18;
  const position = new BufferAttribute(new Float32Array(first + MOST * 4 * 18), 3).setUsage(DynamicDrawUsage);
  const colour = new Float32Array(position.array.length);
  const paint = (at: number, hex: number): void => {
    const c = new Color(hex);
    for (let i = 0; i < 6; i++) colour.set([c.r, c.g, c.b], at + i * 3);
  };
  lit.forEach((corners, i) => {
    quad(position.array as Float32Array, i * 18, ...corners);
    paint(i * 18, LAMP.window);
  });
  for (let i = 0; i < MOST * 4; i++) paint(first + i * 18, i % 4 < 2 ? LAMP.white : LAMP.red);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', new BufferAttribute(colour, 3));
  const lamps = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, fog: false }));
  lamps.name = 'night-lamps';
  lamps.frustumCulled = false;

  const beam = new Mesh(beamShape(), glow());
  beam.name = 'beam';
  const glare = new Mesh(glareShape(), glow());
  glare.name = 'glare';
  glare.visible = false;
  glare.material.depthTest = false;
  // It faces whoever looks, from behind the car as from the seat.
  glare.onBeforeRender = (_renderer, _scene, camera) => {
    camera.getWorldQuaternion(glare.quaternion);
    glare.updateMatrixWorld();
  };
  glare.material.opacity = 0;
  scene.add(lamps, beam, glare);

  function placeLamps(player: PlayerState, states: readonly ActorState[], revealAll: boolean): void {
    const array = position.array as Float32Array;
    array.fill(0, first);
    states.slice(0, MOST).forEach((state, i) => {
      const actor = town.actors[i];
      if (!actor || !hasLamps(actor.spec) || !(state.visible || revealAll)) return;
      const { front, rear, width } = actor.shape;
      const [fx, fz] = [Math.sin(state.heading), -Math.cos(state.heading)];
      // Far lamps are drawn larger, or they would be less than a dot on a small screen.
      const size = Math.min(0.4, Math.max(0.09, Math.hypot(state.x - player.x, state.z - player.z) * 0.005));
      const side = width < 1 ? 0 : width / 2 - 0.25;
      const low = state.y + LAMP.height - size, high = state.y + LAMP.height + size;
      // Front pair, then rear pair; each faces away from the vehicle.
      [1, 1, -1, -1].forEach((way, k) => {
        if (!side && k % 2) return;
        const out = way > 0 ? front + 0.04 : -(rear + 0.04);
        const across = side * (k % 2 ? 1 : -1);
        const x = state.x + fx * out - fz * across, z = state.z + fz * out + fx * across;
        const [dx, dz] = [fz * way * size, -fx * way * size];
        quad(array, first + (i * 4 + k) * 18, [x - dx, low, z - dz], [x + dx, low, z + dz], [x + dx, high, z + dz], [x - dx, high, z - dz]);
      });
    });
    position.needsUpdate = true;
  }

  // The foot of the sky is painted in the colour of the air, so it changes with it.
  const domeColour = dome.geometry.getAttribute('color') as BufferAttribute;
  const low = new Color(NIGHT.air);
  const foot = Array.from({ length: domeColour.count }, (_, i) => i).filter(
    (i) => Math.abs(domeColour.getX(i) - low.r) + Math.abs(domeColour.getY(i) - low.g) + Math.abs(domeColour.getZ(i) - low.b) < 1e-4,
  );

  let brightNow: boolean | undefined;
  function shade(bright: boolean): void {
    if (bright === brightNow) return;
    brightNow = bright;
    const { air, lamps: share } = bright ? NIGHT.bright : NIGHT;
    fog.color.set(air);
    (scene.background as Color).set(air);
    const tint = new Color(air);
    for (const i of foot) domeColour.setXYZ(i, tint.r, tint.g, tint.b);
    domeColour.needsUpdate = true;
    sky.intensity = DAYLIGHT.skyStrength * share.sky;
    sun.intensity = DAYLIGHT.sunStrength * share.sun;
  }

  return {
    objects: [dome, lamps, beam, glare],
    update(player, states, dt, revealAll, bright) {
      shade(bright);
      const dazzler = states.find((state, i) => town.actors[i] && dazzles(player, town.actors[i].spec, state));
      const target = revealAll ? BEAM.high : beamReach(player, !!dazzler);
      shown += (target - shown) * (dt ? Math.min(1, dt * 4) : 1);
      eye.set(player.x, player.y + 1.2, player.z);

      const front = frontReach(town.world.vehicle);
      beam.position.set(player.x + front * Math.sin(player.heading), player.y + 0.05, player.z - front * Math.cos(player.heading));
      beam.rotation.y = -player.heading;
      beam.scale.z = Math.max(1, shown - front);

      // It comes up over half a second and never flashes.
      glare.material.opacity = Math.max(0, Math.min(1, glare.material.opacity + (dazzler ? 1 : -1) * (dt ? dt * 2 : 1)));
      glare.visible = glare.material.opacity > 0;
      const source = dazzler && town.actors[states.indexOf(dazzler)];
      if (source && aheadOfPlayer(player, dazzler) > 0) {
        const out = source.shape.front + 0.1;
        glare.position.set(dazzler.x + out * Math.sin(dazzler.heading), dazzler.y + LAMP.height, dazzler.z - out * Math.cos(dazzler.heading));
        glare.scale.setScalar(Math.min(GLARE.most, Math.max(GLARE.least, GLARE.share * Math.hypot(dazzler.x - player.x, dazzler.z - player.z))));
      }

      placeLamps(player, states, revealAll);
    },
  };
}
