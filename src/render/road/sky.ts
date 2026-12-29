/**
 * The light and air of every picture: game, test pages and film studio.
 * The sky is one mesh round whichever camera draws it: haze at the horizon, blue
 * above, and two pale ridges.
 */
import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial, type Scene,
} from 'three';
import { DAYLIGHT } from '../palette.ts';

const RAIN = { sky: 0x93a6ad, fog: { near: 30, far: 100 }, sunShare: 0.5 };
/**
 * The dark air of a night pass. `lamps` shares the daylight out so that a thing
 * without lights inside the beam still shows on a dim screen; `bright` is the
 * setting of that name, and changes nothing but the picture.
 */
export const NIGHT = {
  air: 0x0b1122, sky: 0x04070f, lamps: { sky: 0.62, sun: 0.16 },
  bright: { air: 0x202c48, lamps: { sky: 1.05, sun: 0.3 } },
};
/** The evening sun, and what it does to the colours of the sky. */
const EVENING = { sun: 0xffb45e, from: [-60, 9, -20] as const, tint: 0xffdcb4 };

const SIDES = 40;
/** Beyond the end of the fog's reach and inside every camera's far plane. */
const RADIUS = 170;

type Height = (i: number) => number;

function dome(night = false): BufferGeometry {
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const band = (radius: number, rows: [Height, number][]) => {
    rows.forEach(([height, hex], k) => {
      const c = new Color(night ? (k < 2 ? NIGHT.air : NIGHT.sky) : hex);
      for (let i = 0; i <= SIDES; i++) {
        const turn = (i / SIDES) * Math.PI * 2;
        const up = height(i % SIDES);
        const r = radius * Math.cos(up);
        position.push(Math.sin(turn) * r, Math.sin(up) * radius, Math.cos(turn) * r);
        colour.push(c.r, c.g, c.b);
        if (!k || !i) continue;
        const a = position.length / 3 - 1, b = a - SIDES - 1;
        // Wound to be seen from inside.
        index.push(a, b, a - 1, b, b - 1, a - 1);
      }
    });
  };
  const flat = (height: number): Height => () => height;
  const wave = (base: number, size: number, n: number): Height => (i) => {
    const turn = (i / SIDES) * Math.PI * 2;
    return base + size * (Math.sin(turn * n) * 0.6 + Math.sin(turn * (n * 2 + 1) + 2) * 0.4);
  };
  const { horizon, skyBand, zenith, ridge, hill } = DAYLIGHT;
  band(RADIUS, [[flat(-0.4), horizon], [flat(0.02), horizon], [flat(0.22), skyBand], [flat(0.7), zenith], [flat(1.57), zenith]]);
  band(RADIUS - 4, [[flat(-0.4), horizon], [flat(0), horizon], [wave(0.06, 0.05, 4), ridge]]);
  band(RADIUS - 8, [[flat(-0.4), horizon], [flat(-0.02), ridge], [wave(0.025, 0.03, 6), hill]]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colour), 3));
  g.setIndex(index);
  return g;
}

const paint = () => new MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false });
const day = paint();
/** The same program, tinted. */
const evening = paint();
evening.color.set(EVENING.tint);

export interface Weather {
  rain?: boolean;
  /** The evening sun, low ahead of a driver going north. */
  lowSun?: boolean;
  night?: boolean;
}

/** The sun and the sky light, without haze or sky: for models on their own. */
export function addLights(scene: Scene, { rain = false, lowSun = false, night = false }: Weather = {}): [HemisphereLight, DirectionalLight] {
  const sun = new DirectionalLight(DAYLIGHT.sun, DAYLIGHT.sunStrength * (rain ? RAIN.sunShare : 1));
  sun.position.set(...DAYLIGHT.sunFrom);
  if (lowSun) {
    sun.color.set(EVENING.sun);
    sun.position.set(...EVENING.from);
  }
  const sky = new HemisphereLight(DAYLIGHT.skyLight, DAYLIGHT.groundLight, DAYLIGHT.skyStrength);
  if (night) {
    sky.intensity = DAYLIGHT.skyStrength * NIGHT.lamps.sky;
    sun.intensity = DAYLIGHT.sunStrength * NIGHT.lamps.sun;
  }
  scene.add(sky, sun);
  return [sky, sun];
}

/** Lights, fog and, in dry weather, the sky. Returns the lights. */
export function addAir(scene: Scene, weather: Weather = {}): [HemisphereLight, DirectionalLight] {
  const air = weather.night ? NIGHT.air : weather.rain ? RAIN.sky : DAYLIGHT.sky;
  const { near, far } = weather.rain ? RAIN.fog : DAYLIGHT.fog;
  scene.background = new Color(air);
  scene.fog = new Fog(air, near, far);
  // A night sky is drawn in rain too: the night picture reads the camera from it.
  if (!weather.rain || weather.night) {
    const sky = new Mesh(dome(weather.night), weather.lowSun && !weather.night ? evening : day);
    sky.name = 'sky';
    sky.renderOrder = -1;
    sky.frustumCulled = false;
    sky.matrixAutoUpdate = false;
    sky.matrixWorldAutoUpdate = false;
    // It goes where the camera goes. Mirrors leave it out: their plain background is the haze.
    sky.onBeforeRender = (_renderer, _scene, camera) => {
      sky.matrixWorld.copyPosition(camera.matrixWorld);
    };
    scene.add(sky);
  }
  return addLights(scene, weather);
}
