/**
 * Mirrors: the glasses in the cabin and the ones the HUD opens. Which road users
 * a mirror shows is the same at every quality level: those the simulation says
 * the driver can see, inside the mirror's angle. High and medium draw them with
 * a camera into a texture; low paints a flat picture with no scene pass.
 *
 * Each picture: `prepare`, then the main view, then `show`.
 */
import {
  Box3,
  type BufferGeometry,
  type Camera,
  Color,
  DataTexture,
  Frustum,
  type Group,
  type Light,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  type PlaneGeometry,
  Quaternion,
  Scene,
  Sphere,
  SRGBColorSpace,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { ActorState, LookTarget } from '../../sim/types.ts';
import { MODEL_COLOURS } from '../kit.ts';
import { mirrorPicture, mirrorPlate } from './mirrorPicture.ts';
import type { Quality } from '../quality.ts';
import type { createRenderer, Rect, TargetView } from '../renderer.ts';

export const MIRROR_LAYER = 1;

export type MirrorId = Extract<LookTarget, `${string}Mirror`>;
/** The open mirrors and their places, as `hud.mirrorRect` gives them. */
export type OpenMirrors = Partial<Record<MirrorId, Rect | null>>;

const FAR = 45;
/** A cabin glass nearer the middle than this looks straight back. */
const CENTRE = 0.2;
/**
 * A side mirror is turned a little out from straight back and down, so the own
 * body fills its inner edge and the ground beside the wheels is in it. Backing,
 * it is tipped down at the rear wheel, turned further out and sees wider, to show
 * the lines on the ground and the next car, the own body only at its inner edge.
 */
const TURN_OUT = (11 * Math.PI) / 180;
const DIP = (8 * Math.PI) / 180;
const BACKING_OUT = (12 * Math.PI) / 180;
/** A low glass tipped further than this shows nothing but the ground at its feet. */
const BACKING_DIP = (22 * Math.PI) / 180;
/** The rear wheel stands about this far in from the tail, m. */
const OVERHANG = 1;
/** Half the width a side mirror sees, as a slope: the same in the glass and in the opened frame. */
const SIDE_HALF = 0.36;
/** The same while backing. */
const BACKING_HALF = 0.55;
/** A body narrower than this each side is a two-wheeler, which shows no flank. */
const FLANK = 0.6;
/** How far a mirror stands out on its arm, so the rear wheel shows beside the body and the door leaves room for the ground, m. */
const ARM = 0.35;
const CAR_ARM = 0.25;
/** A body this wide is a bus or a lorry. */
const WIDE = 2;
const FOV = { inside: 16, side: 18, road: 40 };
const UP = new Vector3(0, 1, 0);
const RIGHT = new Vector3(1, 0, 0);
/** Radius of the HUD's mirror frames, pixels (`--round-hud`). */
const ROUNDED = 16;

interface Look {
  /** Target size. The road mirror opens in the same wide frame as the others. */
  size: [width: number, height: number];
  /** Least time between two passes while the mirror is open. */
  openMs: number;
}

const LEVELS: Record<Exclude<Quality, 'low'>, { car: Look; road: Look; insideMs: number; roadWithin: number }> = {
  high: { car: { size: [384, 192], openMs: 0 }, road: { size: [256, 128], openMs: 66 }, insideMs: 100, roadWithin: 40 },
  medium: { car: { size: [256, 128], openMs: 33 }, road: { size: [160, 80], openMs: 100 }, insideMs: Infinity, roadWithin: 30 },
};
/** The drawn mirror takes its road users this often. */
const DRAWN_MS = 100;
/** Frame times are uneven, so a pass is due a little early. */
const EARLY_MS = 4;
/** Low has no camera mirrors, but backing needs the real ground: one small pass at this pace. */
const LOW_BACKING: Look = { size: [192, 128], openMs: 100 };

interface MirrorsSpec {
  renderer: ReturnType<typeof createRenderer>;
  scene: Scene;
  /** The player's car, placed each frame. */
  car: Object3D;
  /** `userData.mirrors` are its glasses, none to three of them. */
  cabin: Group;
  /** Road users, in the order of the simulation's states. */
  others: { id: string; model: Object3D }[];
  /** Where the roadside mirror hangs and which way it looks, if the level has one. */
  roadMirror?: { x: number; y: number; z: number; heading: number };
}

interface Mirror {
  id: MirrorId;
  camera: PerspectiveCamera;
  /** Position in the car's frame, and the turn from the car's own direction. */
  place: Vector3 | null;
  turn: Quaternion;
  /** The turn while the vehicle is backing, and whether the camera is so turned now. */
  back: Quaternion;
  backing: boolean;
  glass: Mesh | null;
  /** Width over height of the glass, and out to which side it looks: -1, 0 or 1. */
  shape: number;
  out: number;
  plain: Material | null;
  mapped: MeshBasicMaterial | null;
  target: WebGLRenderTarget | null;
  drawnAt: number;
  /** Its texture has road users in it. */
  holds: boolean;
  /** Road users in this mirror's picture, by index. */
  shows: boolean[];
}

/** A mirror shows left and right swapped: the picture's `u` is turned, never the camera. */
function flip(geometry: BufferGeometry): BufferGeometry {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  return geometry;
}

export function createMirrors({ renderer, scene, car, cabin, others, roadMirror }: MirrorsSpec) {
  const built = renderer.quality;
  const level = built === 'low' ? null : LEVELS[built];
  const mirrors: Mirror[] = [];
  const tint = new Color(MODEL_COLOURS.glass);
  tint.convertLinearToSRGB();
  // Swapped for a target's picture without a new program.
  const blank = new DataTexture(new Uint8Array([tint.r * 255, tint.g * 255, tint.b * 255, 255]), 1, 1);
  blank.colorSpace = SRGBColorSpace;
  blank.needsUpdate = true;

  function add(id: MirrorId, fov: number, place: Vector3 | null, turn: number, glass: Mesh | null): void {
    const camera = new PerspectiveCamera(fov, 2, 0.5, FAR);
    // A tall glass shows the same width of road as a wide one, and more of it above and below.
    const size = (glass?.geometry as PlaneGeometry | undefined)?.parameters;
    const out = place && Math.abs(place.x) > CENTRE ? Math.sign(place.x) : 0;
    if (size && size.height > size.width) {
      camera.aspect = size.width / size.height;
      camera.fov = (2 * Math.atan((Math.tan((fov * Math.PI) / 360) * 2) / camera.aspect) * 180) / Math.PI;
      camera.updateProjectionMatrix();
    }
    camera.layers.set(MIRROR_LAYER);
    const tipped = (yaw: number, down: number): Quaternion =>
      new Quaternion().setFromAxisAngle(UP, yaw).multiply(new Quaternion().setFromAxisAngle(RIGHT, -down));
    // Down to the ground by the rear wheel, however far back and high up that is.
    const down = out && place ? Math.min(BACKING_DIP, Math.max(DIP, Math.atan(place.y / Math.max(2, tail - place.z - OVERHANG)))) : 0;
    let target: WebGLRenderTarget | null = null;
    let mapped: MeshBasicMaterial | null = null;
    const size2 = level ? (id === 'roadMirror' ? level.road : level.car).size : out ? LOW_BACKING.size : null;
    if (size2) {
      // The largest size for this visit's level, made once.
      target = new WebGLRenderTarget(...size2);
      target.texture.colorSpace = SRGBColorSpace;
      mapped = new MeshBasicMaterial({ map: target.texture, fog: false });
    }
    const plain = glass ? (glass.material as Material) : null;
    if (glass) flip(glass.geometry);
    if (glass && mapped && level) glass.material = mapped;
    mirrors.push({
      id, camera, place, glass, plain, mapped, target, out,
      shape: size ? size.width / size.height : 2,
      turn: tipped(turn, out ? DIP : 0),
      back: out ? tipped(Math.PI + out * BACKING_OUT, down) : tipped(turn, 0),
      backing: false,
      drawnAt: -Infinity,
      holds: false,
      shows: others.map(() => false),
    });
  }

  const bounds = new Box3().setFromObject(car);
  const own = bounds.getSize(new Vector3());
  // From the car's own frame: the models face down -z.
  const tail = bounds.max.z - car.position.z;
  const flank = Math.min(own.x, own.z) / 2 >= FLANK;
  const arm = Math.min(own.x, own.z) >= WIDE ? ARM : CAR_ARM;
  for (const [side, glass] of Object.entries((cabin.userData.mirrors ?? {}) as Record<string, Mesh>)) {
    const x = glass.position.x;
    const out = Math.abs(x) > CENTRE ? Math.sign(x) : 0;
    add(`${side}Mirror` as MirrorId, out ? FOV.side : FOV.inside, glass.position.clone().setX(x + (flank ? out * arm : 0)), Math.PI + out * TURN_OUT, glass);
  }
  if (roadMirror) add('roadMirror', FOV.road, null, 0, null);

  if (flank) car.traverse((o) => o.layers.enable(MIRROR_LAYER));

  const radii = others.map(({ model }) => {
    const size = new Box3().setFromObject(model).getSize(new Vector3());
    return Math.max(size.x, size.z) / 2;
  });
  const wasVisible = others.map(() => false);
  const frustum = new Frustum();
  const projection = new Matrix4();
  const sphere = new Sphere();
  let lastPass = -Infinity;
  let listedAt = -Infinity;
  let states: ActorState[] = [];
  let passes = 0;
  let calls = 0;

  const quad = new Mesh<BufferGeometry, Material>();
  // The same program as the car's reverse lamps and its cabin glasses.
  const painted = new MeshBasicMaterial({ vertexColors: true, fog: false });
  /** By frame size: the plate for a camera's picture and the painted one, corners rounded as the HUD's frames are. */
  const plates = new Map<number, [plate: BufferGeometry, picture: BufferGeometry]>();
  const overlay = new Scene();
  // The scene's own air, or three would build the glasses' program a second time for this quad.
  overlay.fog = scene.fog;
  overlay.add(quad, ...scene.children.filter((o) => (o as Light).isLight).map((light) => light.clone()));
  // Set back a little: the painted road stands proud of its sky and grass.
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  flat.position.z = 0.5;

  function aim(mirror: Mirror): void {
    const { camera, place } = mirror;
    const turn = mirror.backing ? mirror.back : mirror.turn;
    if (place) {
      camera.position.copy(place).applyQuaternion(car.quaternion).add(car.position);
      camera.quaternion.copy(car.quaternion).multiply(turn);
    } else {
      camera.position.set(roadMirror!.x, roadMirror!.y, roadMirror!.z);
      camera.quaternion.setFromAxisAngle(UP, -roadMirror!.heading);
    }
    camera.updateMatrixWorld();
  }

  /** The opened frame is wide and the glass may be tall: each gets the same width of road, unstretched. */
  function frame(mirror: Mirror, open: Rect | null | undefined): void {
    if (!mirror.out) return;
    const { camera } = mirror;
    const aspect = open ? open.width / open.height : mirror.shape;
    const fov = (Math.atan((mirror.backing ? BACKING_HALF : SIDE_HALF) / aspect) * 360) / Math.PI;
    if (camera.aspect === aspect && camera.fov === fov) return;
    camera.aspect = aspect;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  function inReach(mirror: Mirror): boolean {
    const within = (level ?? LEVELS.medium).roadWithin;
    return mirror.place !== null || car.position.distanceTo(mirror.camera.position) <= within;
  }

  function list(mirror: Mirror): void {
    const { camera, shows } = mirror;
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const reach = inReach(mirror);
    for (let i = 0; i < others.length; i++) {
      const state = states[i]!;
      sphere.center.set(state.x, state.y + 0.8, state.z);
      sphere.radius = radii[i]!;
      shows[i] = reach && state.visible && frustum.intersectsSphere(sphere);
    }
  }

  /** A still picture holds no road users, so it can never show one that has gone. */
  function render(mirror: Mirror, still: boolean): void {
    for (let i = 0; i < others.length; i++) {
      const { model } = others[i]!;
      wasVisible[i] = model.visible;
      model.visible = !still && mirror.shows[i]!;
    }
    // From inside, the own vehicle is hidden from the driver but not from its own side mirrors.
    const hidden = car.visible;
    car.visible = flank && mirror.out !== 0;
    const gl = renderer.renderer;
    gl.setRenderTarget(mirror.target);
    gl.render(scene, mirror.camera);
    calls = gl.info.render.calls;
    gl.setRenderTarget(null);
    for (let i = 0; i < others.length; i++) others[i]!.model.visible = wasVisible[i]!;
    car.visible = hidden;
    mirror.holds = !still;
  }

  function pass(mirror: Mirror, time: number, still: boolean): void {
    render(mirror, still);
    mirror.drawnAt = lastPass = time;
    passes++;
  }

  /** The one mirror to draw this picture: an open one first, then the cabin's glasses. */
  function choose(time: number, open: OpenMirrors, inside: boolean): void {
    let next: Mirror | null = null;
    let anyOpen = false;
    for (const mirror of mirrors) {
      if (!open[mirror.id]) continue;
      anyOpen = true;
      if (!next || mirror.drawnAt < next.drawnAt) next = mirror;
    }
    if (anyOpen) {
      renderer.claimMirror();
      const { openMs } = next!.place ? level!.car : level!.road;
      // Taking turns at one pace gives two open mirrors half the rate each.
      if (time - lastPass >= openMs - EARLY_MS || next!.drawnAt === -Infinity) pass(next!, time, false);
      return;
    }
    if (!inside || renderer.insetInUse) return;
    const live = level!.insideMs === Infinity ? undefined : mirrors.find((m) => m.id === 'insideMirror' && m.glass);
    // A glass that is not live holds the road only: drawn once, and again after it was open.
    const empty = mirrors.find((m) => m.glass && (m.drawnAt === -Infinity || (m !== live && m.holds)));
    if (empty) pass(empty, time, empty !== live);
    else if (live && time - live.drawnAt >= level!.insideMs - EARLY_MS) pass(live, time, false);
    else return;
    renderer.claimMirror();
  }

  /** Low, backing: the open side mirrors take turns at the one small pass. */
  function chooseBacking(time: number, open: OpenMirrors): void {
    let next: Mirror | null = null;
    for (const mirror of mirrors) if (open[mirror.id] && mirror.out && (!next || mirror.drawnAt < next.drawnAt)) next = mirror;
    if (!next) return;
    renderer.claimMirror();
    if (time - lastPass >= LOW_BACKING.openMs - EARLY_MS || next.drawnAt === -Infinity) pass(next, time, false);
  }

  /** True where the mirror's frame is filled from its camera this picture. */
  const filmed = (mirror: Mirror): boolean =>
    level !== null && renderer.quality !== 'low' ? true : mirror.backing && mirror.holds;

  /**
   * Before the main view, with the car and road users already placed. `time` is
   * in milliseconds; `inside` is true in the driver view and `backing` in reverse.
   */
  function prepare(time: number, actors: ActorState[], open: OpenMirrors, inside: boolean, backing = false): void {
    states = actors;
    const drawn = renderer.quality === 'low' || !level;
    const listNow = !drawn || time - listedAt >= DRAWN_MS - EARLY_MS;
    for (const mirror of mirrors) {
      if (mirror.glass) mirror.glass.material = drawn ? mirror.plain! : mirror.mapped!;
      mirror.backing = backing;
      // While the extra view holds the passes, blank glass rather than road users that may have gone.
      if (mirror.mapped && level) mirror.mapped.map = mirror.holds && renderer.insetInUse ? blank : mirror.target!.texture;
      aim(mirror);
      frame(mirror, open[mirror.id]);
      if (listNow) list(mirror);
    }
    if (listNow) listedAt = time;
    if (!drawn) choose(time, open, inside);
    else if (backing) chooseBacking(time, open);
  }

  const paint = new Color();
  const before = new Color();
  const point = new Vector3();

  /** Fills part of the mirror's frame, given in shares of its width and height from the top left. */
  function fill(rect: Rect, colour: number, left: number, top: number, right: number, bottom: number): void {
    const x0 = Math.max(0, left);
    const x1 = Math.min(1, right);
    const y0 = Math.max(0, top);
    const y1 = Math.min(1, bottom);
    if (x1 <= x0 || y1 <= y0) return;
    part.x = rect.x + x0 * rect.width;
    part.y = rect.y + y0 * rect.height;
    part.width = (x1 - x0) * rect.width;
    part.height = (y1 - y0) * rect.height;
    fillColour = colour;
    renderer.within(part, clear);
  }

  const part: Rect = { x: 0, y: 0, width: 0, height: 0 };
  let fillColour = 0;
  function clear(): void {
    renderer.renderer.setClearColor(paint.set(fillColour), 1);
    renderer.renderer.clear(true, true, false);
  }

  function platesFor({ width, height }: Rect): [BufferGeometry, BufferGeometry] {
    const key = Math.round(width) * 10000 + Math.round(height);
    let found = plates.get(key);
    if (!found) {
      const rx = Math.min(1, (2 * ROUNDED) / width);
      const ry = Math.min(1, (2 * ROUNDED) / height);
      plates.set(key, (found = [flip(mirrorPlate(rx, ry)), mirrorPicture(rx, ry)]));
    }
    return found;
  }

  const order = others.map((_, i) => i);
  const depth = others.map(() => 0);

  /** Low's picture: painted road, then each road user as a small vehicle shape, far ones first. */
  function sketch(mirror: Mirror, rect: Rect): void {
    renderer.renderer.getClearColor(before);
    const alpha = renderer.renderer.getClearAlpha();
    quad.geometry = platesFor(rect)[1];
    quad.material = painted;
    renderer.within(rect, blit);
    const { camera, shows } = mirror;
    // The own flank and rear wheel, at the inner edge of the picture, which is swapped left for right.
    if (flank && mirror.out) {
      const edge = mirror.out < 0 ? [0.86, 1] : [0, 0.14];
      fill(rect, 0x8f9aa3, edge[0]!, 0.12, edge[1]!, 0.8);
      fill(rect, 0x22262b, edge[0]!, 0.72, edge[1]!, 0.95);
    }
    for (let i = 0; i < others.length; i++) {
      depth[i] = camera.position.distanceTo(others[i]!.model.position);
    }
    order.sort((a, b) => depth[b]! - depth[a]!);
    const tall = 1 / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (const i of order) {
      if (!shows[i]) continue;
      const state = states[i]!;
      point.set(state.x, state.y + 0.8, state.z).project(camera);
      const x = (1 - point.x) / 2;
      const y = (1 - point.y) / 2;
      const h = (1.5 * tall) / Math.max(1, depth[i]!);
      const w = (radii[i]! < 1.2 ? h * 0.4 : h) / camera.aspect;
      fill(rect, 0x22262b, x - w / 2, y + h * 0.25, x + w / 2, y + h / 2);
      fill(rect, 0x8c3b3b, x - w / 2, y - h / 2, x + w / 2, y + h * 0.3);
      fill(rect, 0x9fc3d6, x - w * 0.35, y - h * 0.38, x + w * 0.35, y - h * 0.08);
    }
    renderer.renderer.setClearColor(before, alpha);
  }

  function blit(): void {
    renderer.renderer.render(overlay, flat);
  }

  /** After the main view: every open mirror into its place. */
  function show(open: OpenMirrors): void {
    for (const mirror of mirrors) {
      const rect = open[mirror.id];
      if (!rect) continue;
      renderer.claimMirror();
      // Too far along the road, the roadside mirror is only its frame.
      if (!inReach(mirror)) continue;
      if (!filmed(mirror)) sketch(mirror, rect);
      else {
        quad.geometry = platesFor(rect)[0];
        quad.material = mirror.mapped!;
        renderer.within(rect, blit);
      }
    }
  }

  const views: TargetView[] = mirrors.flatMap(({ target, camera }) => (target ? [{ target, camera }] : []));

  /** Instead of `renderer.warmUp`, so the mirror programs are built before the first tap. */
  async function warmUp(cameras: Camera[]): Promise<void> {
    for (const mirror of mirrors) aim(mirror);
    const [first] = mirrors;
    const [plate, picture] = platesFor({ x: 0, y: 0, width: 180, height: 96 });
    quad.geometry = first?.mapped ? plate : picture;
    quad.material = first?.mapped ?? painted;
    renderer.renderer.render(overlay, flat);
    await renderer.warmUp(scene, cameras, views);
    // Warm-up drew everything, hidden road users too: none of that may stay on a glass.
    for (const mirror of mirrors) if (mirror.target) render(mirror, true);
  }

  function dispose(): void {
    for (const { target, mapped, glass, plain } of mirrors) {
      if (glass) glass.material = plain!;
      target?.dispose();
      mapped?.dispose();
    }
    for (const pair of plates.values()) for (const geometry of pair) geometry.dispose();
    painted.dispose();
    blank.dispose();
  }

  return {
    prepare,
    show,
    warmUp,
    dispose,
    ids: mirrors.map((m) => m.id),
    /** Ids of the road users in a mirror's picture, as of the last `prepare`. */
    shows(id: MirrorId): string[] {
      const mirror = mirrors.find((m) => m.id === id);
      return mirror ? others.filter((_, i) => mirror.shows[i]).map((o) => o.id) : [];
    },
    /** Scene passes so far, and the draw calls of the last one. */
    stats: () => ({ passes, calls }),
  };
}
