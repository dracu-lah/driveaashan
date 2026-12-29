/** Every colour of the models and the scenery, and the light they are seen in. */

/** Vertex colours of the one shared material. */
export const MODEL_COLOURS = {
  teal: 0x169a98,
  tealDeep: 0x0a4a4b,
  cream: 0xf5efe0,
  silver: 0xb9bcc0,
  maroon: 0x8e3b46,
  blue: 0x2f5f9e,
  green: 0x2f7a3e,
  red: 0xc93a2c,
  yellow: 0xf2c230,
  brown: 0x7a4a2c,
  straw: 0xd9bd6a,
  dark: 0x2c2a30,
  tyre: 0x232127,
  interior: 0x3a3740,
  glass: 0x2d4a63,
  white: 0xf7f3e8,
  lamp: 0xfff2b8,
  skin: 0xa86c48,
  skinDeep: 0x8a5436,
  hair: 0x1f1a18,
  greyHair: 0x9c9690,
  shirtPink: 0xc9657a,
  shirtSky: 0x6f9fc4,
  shirtLeaf: 0x5d9461,
  plum: 0x6d4a7c,
  mundu: 0xefeadb,
  hen: 0xb5622e,
  dog: 0xb08a5a,
  // Scenery, style A. Nothing here may be amber: amber is kept for meaning.
  grass: 0x93b64c,
  grassWet: 0x74a24c,
  soil: 0xcf7a50,
  laterite: 0xcf7850,
  lateriteLight: 0xd68259,
  lateriteDeep: 0xc76f49,
  lateriteCap: 0xa06a4e,
  leaf: 0x3f8f46,
  leafLight: 0x5f9e3c,
  leafDeep: 0x5f9a48,
  palmTrunk: 0x8f7059,
  nut: 0x7d8f36,
  plasterCream: 0xfaecc8,
  plasterBlue: 0x7cc4bf,
  plasterPink: 0xf0b79f,
  plasterGreen: 0xbfdca6,
  roofTile: 0xd3623f,
  roofTileDeep: 0xbb5033,
  wood: 0x8a5a3e,
  concrete: 0xcabfae,
  concreteDeep: 0xa0968a,
  wire: 0x35333a,
  signRed: 0xc22b2b,
  signBlue: 0x2456a6,
  signWhite: 0xf7f5ee,
  signBlack: 0x1f1d22,
  signBack: 0x8d9091,
} as const;

/** Our own painted patterns on road vehicles; no operator's or maker's design. Values name `MODEL_COLOURS`. */
export const LIVERY = {
  bus: { body: 'maroon', roof: 'cream', band: 'cream', stripe: 'green', trim: 'red' },
  lorry: { body: 'blue', board: 'green', frame: 'red', flower: 'cream', heart: 'red', plank: 'brown', band: 'green' },
  auto: { body: 'tyre', top: 'yellow' },
  carrier: { body: 'green', top: 'cream' },
} as const;

/** The grass, blended in soft patches from deep to light; `shade` is its colour under a tree. */
export const GRASS = { light: 0xb4c955, mid: 0x93b64c, deep: 0x74a24c, shade: 0x5f9443 } as const;

/** A clear morning after rain: one sun from the front left, one sky light, a warm haze. */
export const DAYLIGHT = {
  /** The haze, and the plain colour behind everything. */
  sky: 0xdfeacb,
  horizon: 0xf3efd2,
  skyBand: 0xbfe3dc,
  zenith: 0x7cc7d6,
  ridge: 0xb3d8c0,
  hill: 0x8fc6a0,
  skyLight: 0xf1f6ea,
  groundLight: 0xaeb877,
  skyStrength: 2.1,
  sun: 0xffe6b0,
  sunStrength: 2.3,
  sunFrom: [-30, 50, -25],
  /** Metres from the camera. */
  fog: { near: 60, far: 175 },
} as const;
