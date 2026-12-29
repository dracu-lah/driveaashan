/**
 * Road signs, drawn by us as flat shapes. They follow the meaning of the Indian
 * signs and are not copies of any sign file.
 */
import { BoxGeometry, Matrix4, Shape, ShapeGeometry, Vector3 } from 'three';
import { type ModelColour, type Parts, place } from '../kit.ts';

export const SIGN_KINDS = ['bendRight', 'bendLeft', 'hump', 'school', 'limit25', 'narrow', 'parking', 'horn', 'hillUp', 'hillDown', 'stop', 'giveWay', 'noOvertaking', 'noUTurn', 'sideRoadLeft', 'sideRoadRight', 'crossRoad',
  'roundabout', 'pedestrianCrossing', 'railGate', 'railNoGate', 'signals'] as const;
export type SignKind = (typeof SIGN_KINDS)[number];

type P = [x: number, y: number];
/** Depth of each painted layer, so layers do not fight. */
const LAYER = 0.006;
/** Height of the plate's lower edge. */
const CLEAR = 1.5;
/** Town plates are read at a junction from 40 m, so they are drawn this much larger. */
const TOWN_SCALE = 1.35;
const TOWN_FROM = SIGN_KINDS.indexOf('stop');

function circle(x: number, y: number, radius: number, sides = 10): P[] {
  return Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return [x + radius * Math.cos(a), y + radius * Math.sin(a)];
  });
}

/** Warning triangle, point up, centred on its middle. */
function triangle(side: number): P[] {
  const h = (side * Math.sqrt(3)) / 2;
  return [[-side / 2, -h / 3], [side / 2, -h / 3], [0, (2 * h) / 3]];
}

class Plate {
  private readonly parts: Parts;
  private readonly matrix: Matrix4;

  constructor(parts: Parts, matrix: Matrix4) {
    this.parts = parts;
    this.matrix = matrix;
  }

  fill(colour: ModelColour, points: P[], layer: number): void {
    const shape = new Shape();
    points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    this.parts.add(new ShapeGeometry(shape), colour, this.matrix.clone().multiply(place(0, 0, layer * LAYER)));
  }

  /** The outline plate and its grey back. */
  board(rim: ModelColour, points: P[]): void {
    this.fill(rim, points, 0);
    const turned = this.matrix.clone().multiply(place(0, 0, -LAYER, 0, Math.PI, 0));
    const shape = new Shape();
    points.forEach(([x, y], i) => (i ? shape.lineTo(-x, y) : shape.moveTo(-x, y)));
    this.parts.add(new ShapeGeometry(shape), 'signBack', turned);
  }

  /** A thick line through the points. */
  line(colour: ModelColour, points: P[], width: number, layer = 2): void {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1];
      const [bx, by] = points[i];
      const length = Math.hypot(bx - ax, by - ay);
      const nx = ((ay - by) / length) * (width / 2);
      const ny = ((bx - ax) / length) * (width / 2);
      this.fill(colour, [[ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny], [ax + nx, ay + ny]], layer);
      if (i < points.length - 1) this.fill(colour, circle(bx, by, width / 2, 8), layer);
    }
  }
}

function warning(plate: Plate): void {
  plate.board('signRed', triangle(1.0));
  plate.fill('signWhite', triangle(0.76), 1);
}

function disc(plate: Plate, rim: ModelColour, middle: ModelColour): void {
  plate.board(rim, circle(0, 0, 0.36, 24));
  plate.fill(middle, circle(0, 0, 0.29, 24), 1);
}

function bend(plate: Plate, turn: 1 | -1): void {
  warning(plate);
  const path: P[] = [[-0.07, -0.13], [-0.07, 0.01], [-0.04, 0.07], [0.02, 0.11]];
  plate.line('signBlack', path.map(([x, y]) => [x * turn, y]), 0.065);
  plate.fill('signBlack', [[0, 0.17], [0.13 * turn, 0.14], [0.05 * turn, 0.04]], 2);
}

/** A walking child of about 0.24 m on the plate. */
function child(plate: Plate, x: number, size: number): void {
  const at = (dx: number, dy: number): P => [x + dx * size, -0.12 + dy * size];
  plate.fill('signBlack', circle(...at(0, 0.225), 0.034 * size), 2);
  plate.line('signBlack', [at(0, 0.18), at(0, 0.09)], 0.055 * size);
  plate.line('signBlack', [at(-0.06, 0), at(0, 0.09), at(0.05, 0.04), at(0.05, -0.0)], 0.03 * size);
  plate.line('signBlack', [at(-0.07, 0.11), at(0, 0.16), at(0.07, 0.11)], 0.025 * size);
}

/** A wedge of road: its high end on the right going up, on the left going down. */
function hill(plate: Plate, up: 1 | -1): void {
  warning(plate);
  plate.fill('signBlack', [[-0.22, -0.12], [0.22, -0.12], [0.22 * up, 0.08]], 2);
}

const PICTURES: Record<SignKind, (plate: Plate) => void> = {
  hillUp: (plate) => hill(plate, 1),
  hillDown: (plate) => hill(plate, -1),
  bendRight: (plate) => bend(plate, 1),
  bendLeft: (plate) => bend(plate, -1),
  hump: (plate) => {
    warning(plate);
    const arch: P[] = Array.from({ length: 9 }, (_, i) => {
      const a = Math.PI * (1 - i / 8);
      return [0.17 * Math.cos(a), -0.08 + 0.13 * Math.sin(a)];
    });
    plate.fill('signBlack', arch, 2);
    plate.line('signBlack', [[-0.24, -0.095], [0.24, -0.095]], 0.04);
  },
  school: (plate) => {
    warning(plate);
    child(plate, -0.08, 1.05);
    child(plate, 0.1, 0.82);
  },
  limit25: (plate) => {
    disc(plate, 'signRed', 'signWhite');
    plate.line('signBlack', [[-0.17, 0.08], [-0.13, 0.12], [-0.06, 0.12], [-0.03, 0.08], [-0.04, 0.03], [-0.17, -0.12], [-0.02, -0.12]], 0.042);
    plate.line('signBlack', [[0.17, 0.12], [0.05, 0.12], [0.04, 0.01], [0.11, 0.025], [0.17, -0.02], [0.17, -0.08], [0.12, -0.12], [0.04, -0.11]], 0.042);
  },
  narrow: (plate) => {
    warning(plate);
    plate.line('signBlack', [[-0.14, -0.12], [-0.14, -0.04], [-0.05, 0.07], [-0.05, 0.16]], 0.045);
    plate.line('signBlack', [[0.14, -0.12], [0.14, -0.04], [0.05, 0.07], [0.05, 0.16]], 0.045);
  },
  parking: (plate) => {
    plate.board('signBlue', [[-0.32, -0.32], [0.32, -0.32], [0.32, 0.32], [-0.32, 0.32]]);
    plate.line('signWhite', [[-0.09, -0.2], [-0.09, 0.18], [0.04, 0.18], [0.12, 0.12], [0.12, 0.05], [0.04, -0.01], [-0.09, -0.01]], 0.075, 1);
  },
  horn: (plate) => {
    disc(plate, 'signBlue', 'signBlue');
    plate.fill('signWhite', [[-0.06, 0.025], [0.17, 0.12], [0.17, -0.12], [-0.06, -0.025]], 2);
    plate.line('signWhite', [[-0.05, 0], [-0.13, 0]], 0.05);
    plate.fill('signWhite', circle(-0.16, 0, 0.055), 2);
  },
  stop: (plate) => {
    const octagon = (r: number): P[] => Array.from({ length: 8 }, (_, i) => {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      return [r * Math.cos(a), r * Math.sin(a)];
    });
    plate.board('signWhite', octagon(0.46));
    plate.fill('signRed', octagon(0.42), 1);
    LETTERS.forEach((strokes, i) => {
      for (const stroke of strokes) plate.line('signWhite', stroke.map(([x, y]) => [x + (i - 1.5) * 0.175, y]), 0.04);
    });
  },
  giveWay: (plate) => {
    plate.board('signRed', inverted(1.1));
    plate.fill('signWhite', inverted(0.76), 1);
  },
  noOvertaking: (plate) => {
    disc(plate, 'signRed', 'signWhite');
    // Traffic keeps left, so the car that overtakes is the red one on the right.
    for (const [x, colour] of [[-0.12, 'signBlack'], [0.12, 'signRed']] as const) {
      const at = (dx: number, dy: number): P => [x + dx, dy];
      plate.fill(colour, [at(-0.095, -0.09), at(0.095, -0.09), at(0.095, 0.02), at(-0.095, 0.02)], 2);
      plate.fill(colour, [at(-0.07, 0.02), at(0.07, 0.02), at(0.045, 0.1), at(-0.045, 0.1)], 2);
      for (const dx of [-0.065, 0.065]) plate.fill(colour, [at(dx - 0.022, -0.13), at(dx + 0.022, -0.13), at(dx + 0.022, -0.09), at(dx - 0.022, -0.09)], 2);
    }
  },
  noUTurn: (plate) => {
    disc(plate, 'signRed', 'signWhite');
    // Keeping left, a U-turn goes round to the right.
    const over: P[] = Array.from({ length: 7 }, (_, i) => {
      const a = Math.PI * (1 - i / 6);
      return [0.09 * Math.cos(a), 0.05 + 0.09 * Math.sin(a)];
    });
    plate.line('signBlack', [[-0.09, -0.19], ...over, [0.09, -0.04]], 0.06);
    plate.fill('signBlack', [[0.015, -0.03], [0.165, -0.03], [0.09, -0.15]], 2);
    plate.line('signRed', [[-0.19, 0.19], [0.19, -0.19]], 0.05, 4);
  },
  sideRoadLeft: (plate) => road(plate, [[0, 0.01], [-0.2, 0.01]]),
  sideRoadRight: (plate) => road(plate, [[0, 0.01], [0.2, 0.01]]),
  crossRoad: (plate) => road(plate, [[-0.21, 0], [0.21, 0]]),
  roundabout: (plate) => {
    warning(plate);
    // Three arrows going round clockwise, as traffic that keeps left does.
    for (let k = 0; k < 3; k++) {
      const at = (deg: number, r: number): P => {
        const a = ((deg - k * 120) * Math.PI) / 180;
        return [r * Math.cos(a), 0.01 + r * Math.sin(a)];
      };
      plate.line('signBlack', [at(130, 0.12), at(110, 0.12), at(90, 0.12), at(70, 0.12)], 0.042);
      plate.fill('signBlack', [at(72, 0.185), at(30, 0.12), at(72, 0.06)], 2);
    }
  },
  pedestrianCrossing: (plate) => {
    warning(plate);
    child(plate, 0, 1.15);
    for (let k = -2; k <= 2; k++) plate.line('signBlack', [[k * 0.11 - 0.02, -0.19], [k * 0.11 + 0.02, -0.14]], 0.045);
  },
  railGate: (plate) => {
    warning(plate);
    for (const y of [-0.06, 0.05]) plate.line('signBlack', [[-0.23, y], [0.23, y]], 0.04);
    for (const x of [-0.19, -0.065, 0.065, 0.19]) plate.line('signBlack', [[x, -0.14], [x, 0.11]], 0.035);
  },
  railNoGate: (plate) => {
    warning(plate);
    const block = (x0: number, x1: number, y0: number, y1: number) => plate.fill('signBlack', [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 2);
    block(-0.2, 0.08, -0.07, 0.04);
    block(0.06, 0.2, -0.07, 0.13);
    block(-0.17, -0.1, 0.04, 0.14);
    for (const x of [-0.14, -0.01, 0.13]) plate.fill('signBlack', circle(x, -0.11, 0.05), 2);
  },
  signals: (plate) => {
    warning(plate);
    plate.fill('signBlack', [[-0.08, -0.18], [0.08, -0.18], [0.08, 0.23], [-0.08, 0.23]], 2);
    for (const [y, colour] of [[0.155, 'signRed'], [0.025, 'yellow'], [-0.105, 'green']] as const) {
      plate.fill(colour, circle(0, y, 0.055), 3);
    }
  },
};

/** S, T, O and P in straight strokes, each 0.12 wide and 0.22 high. */
const LETTERS: P[][][] = [
  [[[0.055, 0.11], [-0.055, 0.11], [-0.055, 0], [0.055, 0], [0.055, -0.11], [-0.055, -0.11]]],
  [[[-0.065, 0.11], [0.065, 0.11]], [[0, 0.11], [0, -0.11]]],
  [[[-0.055, 0.11], [0.055, 0.11], [0.055, -0.11], [-0.055, -0.11], [-0.055, 0.11]]],
  [[[-0.05, -0.11], [-0.05, 0.11], [0.055, 0.11], [0.055, 0], [-0.05, 0]]],
];

const inverted = (side: number): P[] => triangle(side).map(([x, y]) => [-x, -y]);

/** A warning of a junction: the road ahead and the one that meets it. */
function road(plate: Plate, joining: P[]): void {
  warning(plate);
  plate.line('signBlack', [[0, -0.17], [0, 0.22]], 0.08);
  plate.line('signBlack', joining, 0.065);
}

/**
 * Adds one sign on its post. `matrix` puts the foot of the post on the ground;
 * the painted face looks along +z of the matrix.
 */
export function addSign(parts: Parts, kind: SignKind, matrix: Matrix4): void {
  const middle = CLEAR + 0.36;
  const at = (x: number, y: number, z: number) => matrix.clone().multiply(place(x, y, z));
  const post = middle + 0.2;
  parts.add(new BoxGeometry(0.08, post, 0.06), 'concreteDeep', at(0, post / 2, 0));
  const face = at(0, middle, 0.05);
  if (SIGN_KINDS.indexOf(kind) >= TOWN_FROM) face.scale(new Vector3(TOWN_SCALE, TOWN_SCALE, 1));
  const plate = new Plate(parts, face);
  PICTURES[kind](plate);
}
