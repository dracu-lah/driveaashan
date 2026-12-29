/**
 * The marks of a lesson, which the scenery has none of: the stop box and tea
 * cart, the roadside mirror and the stopping strip.
 */
import {
  BoxGeometry, BufferAttribute, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, type Object3D, type PerspectiveCamera, type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeVan } from '../../render/traffic/cars.ts';
import { makeHeightGate } from '../../render/road/heightGate.ts';
import { MIRROR_LAYER } from '../../render/player/mirrors.ts';
import { createQuads } from '../../render/road/quads.ts';
import { standStill } from '../../render/still.ts';
import { placeBay } from '../../sim/bay.ts';
import { pathU, pointOnPath, widthsOnPath, type Path } from '../../sim/path.ts';
import { blockerOutlines } from '../../sim/road/surface.ts';
import type { PlayerState, RuleType, World } from '../../sim/types.ts';
import { frontReach } from '../../sim/vehicle/shape.ts';
import type { Sim } from '../../sim/world.ts';

/** One piece of the stopping strip per metre. */
const STRIP = 40;
/** The tyre path: this many dashes, this many metres apart. */
const DASHES = 9;
const DASH = 0.55;
const LIFT = 0.08;
/** The pin over the player's vehicle is at most this share of the picture's height. */
const PIN_SHARE = 0.05;
/** How far past the bend the roadside mirror looks. */
const MIRROR_SEES = 20;

const paint = (color: number) => new MeshBasicMaterial({ color });
/** Seen through, so that painted lines under a patch still show. */
const patchPaint = (color: number) => new MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false });
const PATCH = { wet: patchPaint(0x3f5f7a), gravel: patchPaint(0xc4a57e), paint: patchPaint(0xf5f2ea) };
const PATCH_STEP = 1.5;
/** Marks that stand are merged by squares this wide, metres, so that far ones are left out. */
const SQUARE = 120;
const YARD_PATCH = 8;
const CREAM = paint(0xf4ecd8);
const AMBER = paint(0xf2a33a);
const WHITE = paint(0xffffff);
const DARK = paint(0x3a2f28);
const WOOD = paint(0x8a5a36);
const MIRROR = paint(0xbfe6ff);
const RIM = paint(0xc93a2c);
const BAY = patchPaint(0xf2a33a);
/** Drawn over whatever stands before it: a marker the own body or a lorry would swallow. */
const THROUGH = new MeshBasicMaterial({ color: 0xffc53d, transparent: true, opacity: 0.75, depthTest: false, depthWrite: false });
const RING = new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, depthWrite: false });
/** A contact this near the own body is rung where it touched, metres. */
const TOUCH = 1.5;
/** A heavy vehicle this near a stop box is looked over, metres. */
const BOX_HIDDEN = 30;
/** A lamp on the mistake view takes this share of the picture's height. */
const LAMP_SHARE = 0.3;
const LAMP_TALL = 3.4;
const LAMP_LIGHTS = [['red', 0xff2a18, 0x4a1a16], ['amber', 0xffb400, 0x4a3a10], ['green', 0x2cff8a, 0x12402a]] as const;
/** How far past its far line a box's arrow still asks for reverse, and how far short for more. */
const PAST = 8;
const SHORT = 10;
/** A height gate draws the camera this far ahead of it. */
const GATE_SEEN = 60;
/** A cone or post this near is what a rider's reveal rings, metres. */
const NEAR_PROP = 6;

const flat = (width: number, length: number, material: MeshBasicMaterial): Mesh => {
  const geometry = new PlaneGeometry(width, length);
  geometry.rotateX(-Math.PI / 2);
  return new Mesh(geometry, material);
};

const block = (w: number, h: number, l: number, x: number, y: number, z: number, material: MeshBasicMaterial): Mesh => {
  const mesh = new Mesh(new BoxGeometry(w, h, l), material);
  mesh.position.set(x, y, z);
  return mesh;
};

export const cone = (): Group => {
  const group = new Group();
  const tip = new Mesh(new CylinderGeometry(0.03, 0.2, 0.7, 8), AMBER);
  tip.position.y = 0.38;
  group.add(tip, block(0.45, 0.06, 0.45, 0, 0.03, 0, DARK));
  return group;
};

const roadPost = (): Group => {
  const group = new Group();
  group.add(block(0.2, 1.9, 0.2, 0, 0.95, 0, WHITE), block(0.34, 0.45, 0.34, 0, 1.7, 0, RIM));
  return group;
};

/** A hand cart with two wheels, a kettle and an amber awning. */
function teaCart(): Group {
  const cart = new Group();
  cart.add(block(1, 0.6, 1.6, 0, 0.75, 0, WOOD), block(1.5, 0.12, 2, 0, 2.05, 0, AMBER));
  for (const z of [-0.75, 0.75]) cart.add(block(0.07, 1, 0.07, -0.45, 1.55, z, DARK), block(0.07, 1, 0.07, 0.45, 1.55, z, DARK));
  for (const x of [-0.5, 0.5]) cart.add(block(0.1, 0.6, 0.6, x, 0.3, 0, DARK));
  cart.add(block(0.3, 0.35, 0.3, 0, 1.22, 0.4, MIRROR), block(0.14, 0.14, 0.14, 0, 1.12, -0.3, WHITE));
  return cart;
}

/** A post with an amber flag, tall enough to be seen past a bus. */
function flag(height: number): Group {
  const group = new Group();
  group.add(block(0.12, height, 0.12, 0, height / 2, 0, DARK), block(0.7, 0.45, 0.06, 0.35, height - 0.22, 0, AMBER));
  return group;
}

/** An arrow lying on the road, pointing toward -z: the way still to go. */
function arrow(): Group {
  const group = new Group();
  const head = new Mesh(new ConeGeometry(0.7, 1.1, 3).rotateX(-Math.PI / 2).scale(1, 0.1, 1), AMBER);
  head.position.z = -0.7;
  group.add(head, block(0.35, 0.06, 1.2, 0, 0, 0.45, AMBER));
  group.visible = false;
  return group;
}

interface RoadMirror {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export function createMarks(scene: Scene, run: Sim) {
  const { path, world, pass } = run;
  const here = { x: 0, y: 0, z: 0, heading: 0 };
  const widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };
  let roadMirror: RoadMirror | undefined;

  /** Everything stood on the road: none of it moves. */
  const standing: Object3D[] = [];

  /** `model` on the road at `u` along the path, `t` metres right of centre. */
  function stand(model: Object3D, on: Path, u: number, t: number, lift = 0): void {
    pointOnPath(on, u, t, here);
    model.position.set(here.x, here.y + lift, here.z);
    model.rotation.y = -here.heading;
    model.traverse((o) => o.layers.enable(MIRROR_LAYER));
    standing.push(model);
  }

  // Parked vehicles that sight and contact know as plain boxes. A second box of the same one draws nothing.
  const parked: { x: number; z: number }[] = [];
  for (const blocker of world.level.blockers ?? []) {
    const road = path.pieces.find((p) => p.road.id === blocker.piece)?.road;
    if (blocker.type !== 'vehicle' || !road) continue;
    const { points } = blockerOutlines(road, blocker)[0]!;
    const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
    const z = points.reduce((sum, p) => sum + p.z, 0) / points.length;
    if (parked.some((p) => Math.hypot(p.x - x, p.z - z) < 3)) continue;
    parked.push({ x, z });
    const u = pathU(path, blocker.piece, (blocker.from + blocker.to) / 2);
    const model = /cart/i.test(blocker.id) ? teaCart() : makeVan('white');
    stand(model, path, u, 0);
    model.position.x = x;
    model.position.z = z;
  }

  /** The outline of a stop box, seen through the own body. */
  const through = (): Group => {
    const group = new Group();
    for (const side of [-1, 1]) {
      const along = flat(0.3, 5, THROUGH);
      along.position.x = side * 1.1;
      const across = flat(2.5, 0.3, THROUGH);
      across.position.z = side * 2.5;
      group.add(along, across);
    }
    return group;
  };

  /** Far lines of the stop boxes, as distances along the path. */
  const boxes: number[] = [];
  const gates: { x: number; z: number }[] = [];
  const things: { x: number; y: number; z: number }[] = [];

  // The bay to end in is painted from the first picture.
  if (pass.parkIn && path.pieces.some((p) => p.road.id === pass.parkIn!.piece)) {
    const bay = placeBay(path, pass.parkIn);
    const group = new Group();
    group.add(flat(bay.width, bay.length, BAY));
    for (const side of [-1, 1]) {
      const along = flat(0.14, bay.length, AMBER);
      along.position.set((side * bay.width) / 2, 0.01, 0);
      const across = flat(bay.width, 0.14, AMBER);
      across.position.set(0, 0.01, (side * bay.length) / 2);
      group.add(along, across);
      for (const end of [-1, 1]) {
        const post = flag(1.3);
        post.position.set((side * bay.width) / 2, 0, (end * bay.length) / 2);
        group.add(post);
      }
    }
    pointOnPath(path, pathU(path, pass.parkIn.piece, pass.parkIn.s), pass.parkIn.t, here);
    group.add(...standStill(group.children.splice(0)));
    group.position.set(bay.x, here.y + LIFT * 2, bay.z);
    group.rotation.y = -bay.heading;
    group.traverse((o) => o.layers.enable(MIRROR_LAYER));
    scene.add(group);
  }

  // Wet, loose and painted stretches are seen before they are felt.
  for (const patch of world.level.patches ?? []) {
    if (!path.pieces.some((p) => p.road.id === patch.piece)) continue;
    for (let s = patch.from; s < patch.to; s += PATCH_STEP) {
      const u = pathU(path, patch.piece, s + PATCH_STEP / 2);
      widthsOnPath(path, u, widths);
      // In a yard it is the ground beside the road that is ridden on.
      const yard = pass.yard?.piece === patch.piece && s >= pass.yard.from && s <= pass.yard.to;
      const width = yard ? YARD_PATCH : widths.left + widths.right;
      const piece = flat(patch.ground === 'paint' ? width * 0.8 : width, patch.ground === 'paint' ? 0.5 : PATCH_STEP + 0.02, PATCH[patch.ground]);
      stand(piece, path, u, yard ? -widths.left - width / 2 : (widths.right - widths.left) / 2, LIFT * 1.5);
    }
  }

  for (const prop of world.level.props) {
    if (prop.passes && !prop.passes.includes(pass.id)) continue;
    if (!path.pieces.some((p) => p.road.id === prop.piece)) continue;
    const u = pathU(path, prop.piece, prop.s);
    if (prop.type === 'stopBox') {
      const box = new Group();
      for (const side of [-1, 1]) {
        const along = flat(0.15, 5, WHITE);
        along.position.x = side * 1.1;
        const across = flat(2.35, 0.15, WHITE);
        across.position.z = side * 2.5;
        box.add(along, across);
      }
      // Its far line is where the front of the car should stop.
      stand(box, path, u - 2.5, -1.2, LIFT);
      widthsOnPath(path, u, widths);
      // The box goes under a long vehicle; the flag at its far line stays beside the driver.
      stand(flag(3), path, u, -widths.left - 0.5);
      // A bus or lorry's own body stands between the camera and its box.
      if (world.vehicle.family === 'heavy') stand(through(), path, u - 2.5, -1.2, LIFT * 2);
      boxes.push(u);
      // The first drive stops beside the tea cart; a level places its own.
      if (world.level.id === 'warmup') stand(teaCart(), path, u + 1.5, -widths.left - 1.2);
    } else if (prop.type === 'heightGate') {
      widthsOnPath(path, u, widths);
      stand(makeHeightGate(prop.height!, widths.left, widths.right), path, u, 0);
      gates.push(pointOnPath(path, u, 0, { x: 0, y: 0, z: 0, heading: 0 }));
    } else if (prop.type === 'cone' || prop.type === 'post') {
      widthsOnPath(path, u, widths);
      const out = prop.type === 'cone' ? 0.8 : 0.2;
      const t = prop.side === 'left' ? -widths.left + out : widths.right - out;
      const model = prop.type === 'cone' ? cone() : roadPost();
      stand(model, path, u, t);
      things.push(model.position);
    } else if (prop.type.startsWith('roadMirror')) {
      const { lineU, exitU } = run.progress;
      const start = pointOnPath(path, lineU, 0, here).heading;
      const bend = pointOnPath(path, exitU, 0, here).heading - start;
      const outside = Math.sin(bend) > 0 ? -1 : 1;
      widthsOnPath(path, u, widths);
      const height = prop.height ?? 2.3;
      const post = new Group();
      post.add(block(0.14, height, 0.14, 0, height / 2, 0, DARK));
      const broken = prop.type !== 'roadMirror';
      const rim = new Mesh(new CircleGeometry(0.62, broken ? 5 : 20), RIM);
      rim.position.set(0, height, 0.08);
      post.add(rim);
      if (!broken) {
        const glass = new Mesh(new CircleGeometry(0.5, 20), MIRROR);
        glass.position.set(0, height, 0.1);
        post.add(glass);
      }
      stand(post, path, u, outside * ((outside < 0 ? widths.left + widths.shoulderLeft : widths.right) + 0.6));
      if (!broken) {
        const { x, y, z } = post.position;
        const seen = pointOnPath(path, exitU + MIRROR_SEES, 0, here);
        roadMirror = { x, y: y + height, z, heading: Math.atan2(seen.x - x, z - seen.z) };
      }
    }
  }

  // The strip is in two colours, so it is two meshes.
  const near = createQuads(STRIP, 0.5, 0.8, CREAM);
  const past = createQuads(STRIP, 0.5, 0.8, AMBER);
  scene.add(near.mesh, past.mesh);

  const squares = new Map<string, Object3D[]>();
  for (const model of standing) {
    const key = `${Math.floor(model.position.x / SQUARE)},${Math.floor(model.position.z / SQUARE)}`;
    squares.set(key, [...(squares.get(key) ?? []), model]);
  }
  for (const models of squares.values()) scene.add(...standStill(models));

  /**
   * The stopping strip: how far the car goes before it stands. Amber is past
   * what the driver can see. "Drive it with help" keeps it on.
   */
  function placeStrip(now: World): void {
    const { delay, brake } = now.level.defaults.vSafe;
    const speed = Math.abs(now.player.speed);
    const shown = now.cue === 'stopStrip' || now.config.assisted;
    const needed = shown ? speed * delay + speed ** 2 / (2 * brake) : 0;
    const from = run.progress.u + frontReach(now.vehicle);
    near.clear();
    past.clear();
    for (let i = 0; i < STRIP && i < needed; i++) {
      pointOnPath(path, from + i + 0.5, now.player.t, here);
      (i < now.sight.distance ? near : past).add(here.x, here.y + LIFT, here.z, -here.heading);
    }
  }

  // On the first try in a yard: where the back wheels go with the wheel held as it is.
  const tyres = pass.yard && pass.prompted ? createQuads(2 * DASHES, 0.12, 0.3, WHITE) : null;
  if (tyres) scene.add(tyres.mesh);

  function placeTyres(now: World): void {
    const { player, vehicle } = now;
    const u = run.progress.u;
    const shown = u > pathU(path, pass.yard!.piece, pass.yard!.from) && u < pathU(path, pass.yard!.piece, pass.yard!.to);
    const way = player.selector === 'R' ? -1 : 1;
    const curve = Math.tan(player.steer) / vehicle.wheelbase;
    let { x, z, heading } = player;
    tyres!.clear();
    if (!shown) return;
    // Backward the path starts behind the back bumper, forward at the back wheels.
    for (let i = 0; i < DASHES; i++) {
      heading += way * curve * DASH;
      x += way * Math.sin(heading) * DASH;
      z -= way * Math.cos(heading) * DASH;
      for (const side of [-1, 1]) {
        const out = (side * (vehicle.width - 0.3)) / 2;
        tyres!.add(x + out * Math.cos(heading), player.y + LIFT, z + out * Math.sin(heading), -heading);
      }
    }
  }

  const ring = new Mesh(new RingGeometry(2.4, 2.9, 32).rotateX(-Math.PI / 2), RING);
  ring.visible = false;
  scene.add(ring);
  /** The box driven past, shown whole over whatever stands on it. */
  const missed = through();
  missed.visible = false;
  scene.add(missed);

  // One mesh for the board and its three lights, large and facing the camera.
  const lamp = (() => {
    const parts = [new PlaneGeometry(1.4, LAMP_TALL), ...LAMP_LIGHTS.map((_, i) => new CircleGeometry(0.46, 20).translate(0, 1.05 - i * 1.05, 0.02))];
    const colours = parts.map((part) => new Float32Array(part.getAttribute('position').count * 3));
    parts.forEach((part, i) => part.setAttribute('color', new BufferAttribute(colours[i]!, 3)));
    const geometry = mergeGeometries(parts)!;
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    mesh.visible = false;
    mesh.renderOrder = 1;
    let shown = '';
    const tint = new Color();
    return {
      mesh,
      light(state: string): void {
        if (state === shown) return;
        shown = state;
        const colour = geometry.getAttribute('color');
        let at = 0;
        parts.forEach((part, i) => {
          const [name, on, off] = LAMP_LIGHTS[i - 1] ?? ['', 0x141318, 0x141318];
          tint.set(name === state ? on : off);
          for (let k = 0; k < part.getAttribute('position').count; k++, at++) colour.setXYZ(at, tint.r, tint.g, tint.b);
        });
        colour.needsUpdate = true;
      },
    };
  })();
  scene.add(lamp.mesh);

  /** The place on a wall, parked vehicle or road user that the own body touches, or nothing. */
  function touched(player: PlayerState): { x: number; y: number; z: number } | null {
    const { wheelbase, frontOverhang, rearOverhang, width } = world.vehicle;
    const sin = Math.sin(player.heading);
    const cos = Math.cos(player.heading);
    let best: { x: number; y: number; z: number } | null = null;
    let least = width / 2 + TOUCH;
    const consider = (x: number, z: number, room = 0): void => {
      const ahead = (x - player.x) * sin - (z - player.z) * cos;
      const along = Math.max(-rearOverhang, Math.min(wheelbase + frontOverhang, ahead));
      const apart = Math.hypot(x - (player.x + along * sin), z - (player.z - along * cos)) - room;
      if (apart >= least) return;
      least = apart;
      best = { x, y: player.y, z };
    };
    for (const { points } of world.outlines) {
      points.forEach((a, i) => {
        const b = points[(i + 1) % points.length]!;
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
        for (let k = 0; k < steps; k++) consider(a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps);
      });
    }
    for (const actor of world.actors) consider(actor.x, actor.z, 0.5);
    return best;
  }

  const more = arrow();
  const back = arrow();
  scene.add(more, back);
  let moved = false;

  /** Standing near a box but not in it: an arrow just past the bumper says which way to go. */
  function placeArrows(now: World): void {
    const speed = Math.abs(now.player.speed);
    moved ||= speed > 1;
    const front = run.progress.u + frontReach(now.vehicle);
    const off = boxes.map((u) => u - front).find((d) => d > -PAST && d < SHORT);
    const stopped = moved && speed < 0.3 && off !== undefined;
    for (const [mark, shown, turned] of [[more, stopped && off! > 2, 0], [back, stopped && off! < -2, Math.PI]] as const) {
      mark.visible = shown;
      if (!shown) continue;
      pointOnPath(path, front + 2, now.player.t, here);
      mark.position.set(here.x, here.y + LIFT * 2, here.z);
      mark.rotation.y = -here.heading + turned;
    }
  }

  const pin = new Mesh(new ConeGeometry(0.5, 1.2, 4).rotateX(Math.PI), AMBER);
  pin.visible = false;
  scene.add(pin);

  /** What a mistake was about where that is no road user: the line run, the box driven past, or what was hit. */
  function mattered(rule: RuleType | undefined, u: number, player: PlayerState): { x: number; y: number; z: number } | null {
    if (rule === 'contact') return touched(player);
    const of = rule === 'ranLine' ? run.town.lines.map((line) => line.u) : rule === 'missedStopBox' ? boxes.map((far) => far - 2.5) : [];
    if (!of.length) return null;
    const near = of.reduce((best, next) => (Math.abs(next - u) < Math.abs(best - u) ? next : best));
    return pointOnPath(path, near, rule === 'ranLine' ? -1 : -1.2, { x: 0, y: 0, z: 0, heading: 0 });
  }

  /** A white ring round what the reveal shows: the line run or box passed gets its own mark besides. */
  function outline(at: { x: number; y: number; z: number } | null, rule?: RuleType, u = 0, eye?: PerspectiveCamera): void {
    const box = at !== null && rule === 'missedStopBox' && boxes.length > 0;
    ring.visible = at !== null && !box;
    if (at) {
      ring.position.set(at.x, at.y + LIFT * 2, at.z);
      // What was touched is a spot, not a vehicle.
      ring.scale.setScalar(rule === 'contact' ? 0.45 : 1);
    }
    missed.visible = box;
    if (box) {
      pointOnPath(path, boxes.reduce((a, b) => (Math.abs(b - u) < Math.abs(a - u) ? b : a)) - 2.5, -1.2, here);
      missed.position.set(here.x, here.y + LIFT * 2, here.z);
      missed.rotation.y = -here.heading;
    }
    const found = at && rule === 'ranLine' ? run.town.lines.find((each) => each.line.kind === 'signal' && each.line.lamp && Math.abs(each.u - u) < 30) : undefined;
    const state = found && run.town.world.lamps.find((each) => each.id === found.line.lamp)?.state;
    lamp.mesh.visible = !!state && !!eye;
    if (!found || !state || !eye) return;
    lamp.light(state);
    widthsOnPath(path, found.u, widths);
    pointOnPath(path, found.u, -(widths.left + 0.9), here);
    lamp.mesh.position.set(here.x, here.y + 3, here.z);
    lamp.mesh.quaternion.copy(eye.quaternion);
    const view = 2 * eye.position.distanceTo(lamp.mesh.position) * Math.tan((eye.fov * Math.PI) / 360);
    // An upright screen has little room beside the road.
    lamp.mesh.scale.setScalar((LAMP_SHARE * view * Math.min(1, eye.aspect * 0.7)) / LAMP_TALL);
  }

  return {
    roadMirror,
    outline,
    mattered,
    /** An amber pin over the player's vehicle, for eyes that are far from it. */
    point(at: { x: number; y: number; z: number } | null, height: number, eye: PerspectiveCamera): void {
      pin.visible = at !== null;
      if (!at) return;
      pin.position.set(at.x, at.y + height + 1.2, at.z);
      // The other's lens is long: a pin of one size would fill an upright screen.
      const view = 2 * eye.position.distanceTo(pin.position) * Math.tan((eye.fov * Math.PI) / 360);
      pin.scale.setScalar(Math.min(1, (PIN_SHARE * view) / 1.2));
    },
    /** The height gate the vehicle is coming to, so the camera can read its board. */
    gateAhead(from: { x: number; z: number; heading: number }): { x: number; z: number } | null {
      return gates.find((gate) => {
        const ahead = (gate.x - from.x) * Math.sin(from.heading) - (gate.z - from.z) * Math.cos(from.heading);
        return ahead > 0 && ahead < GATE_SEEN;
      }) ?? null;
    },
    /** A stop box close enough ahead that a tall body covers it. */
    boxAhead(u: number): boolean {
      return boxes.some((far) => far > u && far - u < BOX_HIDDEN);
    },
    nearProp(from: { x: number; z: number }): { x: number; y: number; z: number } | null {
      return things.find((thing) => Math.hypot(thing.x - from.x, thing.z - from.z) < NEAR_PROP) ?? null;
    },
    /** The marks that move with the car. */
    place(now: World): void {
      placeStrip(now);
      if (tyres) placeTyres(now);
      placeArrows(now);
    },
  };
}
