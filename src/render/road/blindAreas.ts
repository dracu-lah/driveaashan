/**
 * The ground the driver of a heavy vehicle cannot see: under the screen, beside
 * the passenger side and behind the body. Drawn as outlines with diagonal lines.
 * Call `update` with the player and the road's slope (`slopeAt`), and set
 * `mesh.visible` to show it.
 *
 * All sizes are our estimates (E): the line of sight over a sill that is this
 * far below the eye, down to something `HIDDEN_HEIGHT` tall.
 */
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicMaterial } from 'three';
import type { PlayerState, Point2, Vehicle } from '../../sim/types.ts';

type BlindSide = 'front' | 'left' | 'behind';

interface BlindZone {
  side: BlindSide;
  /** Right and ahead of the reference point, convex, in order round. */
  points: [right: number, ahead: number][];
}

const HIDDEN_HEIGHT = 1;
/** The lower edge of the screen and of the far window, below the eye. */
const SILL = 0.6;
const MOST_FRONT = 3;
const MOST_LEFT = 3;
const BEHIND = 6;

export function blindZones(vehicle: Vehicle): BlindZone[] {
  const { eye, width, wheelbase, frontOverhang, rearOverhang } = vehicle;
  const half = width / 2;
  const nose = wheelbase + frontOverhang;
  const tail = -rearOverhang;
  /** How far past an edge `away` metres from the eye the thing stays hidden. */
  const past = (away: number): number => (away * Math.max(0, eye.height - SILL - HIDDEN_HEIGHT)) / SILL;
  const front = Math.min(MOST_FRONT, Math.max(0.6, past(nose - eye.ahead)));
  const left = Math.min(MOST_LEFT, Math.max(0.6, past(eye.right + half)));
  return [
    { side: 'front', points: [[-half, nose], [half, nose], [half, nose + front], [-half, nose + front]] },
    { side: 'left', points: [[-half - left, eye.ahead - 3], [-half, eye.ahead - 2], [-half, nose], [-half - left, nose]] },
    { side: 'behind', points: [[-half, tail - BEHIND], [half, tail - BEHIND], [half, tail], [-half, tail]] },
  ];
}

const COLOUR = 0x7fc4ff;
const LINE = 0.14;
const APART = 0.55;
const LIFT = 0.06;

/** Where the line `right + ahead = c` crosses a convex outline. */
function crossing(points: BlindZone['points'], c: number): Point2[] {
  const out: Point2[] = [];
  points.forEach(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length]!;
    const a = ax + az - c;
    const b = bx + bz - c;
    if (a < 0 === b < 0) return;
    const t = a / (a - b);
    out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t });
  });
  return out;
}

export function createBlindAreas(vehicle: Vehicle) {
  const positions: number[] = [];
  /** A flat strip between two places given as right and ahead. */
  const strip = (ax: number, az: number, bx: number, bz: number): void => {
    const long = Math.hypot(bx - ax, bz - az);
    if (long < 0.01) return;
    const sx = ((az - bz) / long) * (LINE / 2);
    const sz = ((bx - ax) / long) * (LINE / 2);
    for (const [x, z] of [[ax - sx, az - sz], [bx - sx, bz - sz], [bx + sx, bz + sz], [ax - sx, az - sz], [bx + sx, bz + sz], [ax + sx, az + sz]] as const) {
      positions.push(x, LIFT, -z);
    }
  };
  for (const { points } of blindZones(vehicle)) {
    points.forEach(([ax, az], i) => strip(ax, az, ...points[(i + 1) % points.length]!));
    const sums = points.map(([x, z]) => x + z);
    for (let c = Math.min(...sums) + APART; c < Math.max(...sums); c += APART) {
      const [a, b] = crossing(points, c);
      if (a && b) strip(a.x, a.z, b.x, b.z);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  const colour = new Color(COLOUR);
  const colours = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) colour.toArray(colours, i);
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  mesh.name = 'blindAreas';
  mesh.visible = false;
  mesh.rotation.order = 'YXZ';

  return {
    mesh,
    update(player: PlayerState, slope = 0): void {
      mesh.position.set(player.x, player.y, player.z);
      mesh.rotation.set(Math.atan(slope), -player.heading, 0);
    },
  };
}
