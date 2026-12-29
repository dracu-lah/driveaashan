/** A practice ground: its floor and paint as a yard, its posts and kerbs, and a frame on the next place to reach. */
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { placeBay, type PlacedBay } from '../../sim/bay.ts';
import { createPath } from '../../sim/path.ts';
import { resolve } from '../../sim/road/junction.ts';
import type { PlacedGround } from '../../sim/road/grounds.ts';
import { lanePoint } from '../../sim/road/lane.ts';
import { KERB, POST } from '../../sim/road/solids.ts';
import { heightAt } from '../../sim/road/surface.ts';
import type { Road } from '../../sim/types.ts';
import { buildYard } from './junctionMesh.ts';
import { MODEL_COLOURS, Parts } from '../kit.ts';
import { makeWalker } from '../traffic/people.ts';

const FRAME = { wide: 0.18, lift: 0.05 };
/** The floor inside the frame: seen through, so that painted lines under it still show. */
const FILL = new MeshBasicMaterial({ color: MODEL_COLOURS.yellow, transparent: true, opacity: 0.35, depthWrite: false });
/** The one who calls a long vehicle back is drawn this much larger than life, to be seen past its own body. */
const HELPER = 1.5;

/** The yellow frame round the place to reach, on ground at height `ground`. */
export function bayFrame({ x, z, heading, width, length }: PlacedBay, ground: number): Mesh {
  const y = ground + FRAME.lift;
  const parts = new Parts();
  const side = (right: number, ahead: number, wide: number, long: number) =>
    parts.box(
      'yellow', wide, 0.02, long,
      x + right * Math.cos(heading) + ahead * Math.sin(heading), y, z + right * Math.sin(heading) - ahead * Math.cos(heading),
      0, -heading, 0,
    );
  for (const end of [-1, 1]) {
    side((end * width) / 2, 0, FRAME.wide, length);
    side(0, (end * length) / 2, width, FRAME.wide);
  }
  const frame = parts.mesh('next');
  const fill = new Mesh(new PlaneGeometry(width, length).rotateX(-Math.PI / 2), FILL);
  fill.position.set(x, ground + FRAME.lift / 2, z);
  fill.rotation.y = -heading;
  frame.add(fill);
  return frame;
}

/** Stands just past the deep end of the bay, the end away from the road, facing back along it. */
function helper(road: Road, { x, z, heading, width, length }: PlacedBay): Group {
  const end = (way: number) => ({ x: x + way * (length / 2 + 1) * Math.sin(heading), z: z - way * (length / 2 + 1) * Math.cos(heading), way });
  const off = (p: { x: number; z: number }) => Math.min(...road.x.map((roadX, i) => Math.hypot(p.x - roadX, p.z - road.z[i]!)));
  const deep = off(end(1)) > off(end(-1)) ? end(1) : end(-1);
  const figure = makeWalker({ height: 1.66, skin: 'skinDeep', hair: 'hair', top: 'yellow', bottom: 'dark', wrap: false });
  const beside = width / 2 - 0.8;
  figure.position.set(deep.x + beside * Math.cos(heading), road.y[0]!, deep.z + beside * Math.sin(heading));
  figure.rotation.y = -heading + (deep.way > 0 ? Math.PI : 0);
  figure.scale.setScalar(HELPER);
  return figure;
}

/** `called` is a ground where a helper stands behind the first bay. */
export function buildGroundMesh(road: Road, { layout, places }: PlacedGround, called = false) {
  const group = buildYard(road, layout);
  const at = { x: 0, z: 0, heading: 0 };
  const world = (s: number, t: number) => {
    lanePoint(road, s, t, false, at);
    return { x: at.x, y: heightAt(road, s, t), z: at.z };
  };
  const solid = new Parts();
  for (const point of layout.posts ?? []) {
    const { x, y, z } = world(...resolve(road, point));
    solid.box('signWhite', POST.half * 2, POST.height, POST.half * 2, x, y + POST.height / 2, z);
    solid.box('signRed', POST.half * 2.4, 0.16, POST.half * 2.4, x, y + POST.height - 0.08, z);
  }
  for (const run of layout.kerbs ?? []) {
    for (let i = 1; i < run.length; i++) {
      const a = world(...resolve(road, run[i - 1]));
      const b = world(...resolve(road, run[i]));
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      solid.box(
        'concrete', KERB.half * 2, KERB.height, length + KERB.half * 2,
        (a.x + b.x) / 2, a.y + KERB.height / 2, (a.z + b.z) / 2, 0, Math.atan2(b.x - a.x, b.z - a.z), 0,
      );
    }
  }
  if (layout.posts?.length || layout.kerbs?.length) group.add(solid.mesh('solids'));

  const path = createPath({ [road.id]: road }, [{ piece: road.id }]);
  const frames = places.map(({ bay }) => {
    const frame = bayFrame(placeBay(path, bay), heightAt(road, bay.s, bay.t));
    frame.visible = false;
    return frame;
  });
  const garage = called ? places[0] : undefined;
  if (garage) group.add(helper(road, placeBay(path, garage.bay)));
  const marks = new Group();
  if (frames.length) marks.add(...frames);
  group.add(marks);
  return { group, show: (next: number) => frames.forEach((frame, i) => (frame.visible = i === next)) };
}
