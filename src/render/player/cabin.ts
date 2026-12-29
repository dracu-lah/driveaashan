/**
 * The player's car seen from the driver's seat, in the same frame as the
 * outside model: origin at the middle of the rear axle. Right-hand drive.
 *
 * Draw it with a camera at the car's eye point, about 60 degrees vertical field
 * and near plane 0.1. The dashboard stays in the lower 30% of that view.
 */
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { CarId } from '../../sim/types.ts';
import { CARS } from '../../sim/vehicle/index.ts';
import { type ModelColour, Parts, place } from '../kit.ts';
import { mirrorPicture } from './mirrorPicture.ts';

/** A vehicle has any of these, or none. */
interface CabinMirrors {
  inside?: Mesh;
  left?: Mesh;
  right?: Mesh;
}

/**
 * 6 draw calls. `userData.wheel.rotation.z` turns the steering wheel (positive
 * is left). `userData.mirrors` are the three glasses, ready for a render
 * texture: flip `u`, not the camera.
 */
export function makeCabin(id: CarId, paint: ModelColour = 'teal'): Group {
  const car = CARS[id];
  const eye = car.eye;
  const half = car.width / 2;
  const wheelX = eye.right;
  /** z of a point `d` metres in front of the eye. */
  const at = (d: number) => -(eye.ahead + d);
  /** Heights are kept relative to the eye, so both cars frame the road alike. */
  const y = (below: number) => eye.height - below;

  const dash = new Parts();
  dash.box('interior', car.width - 0.1, 0.24, 0.22, 0, y(0.37), at(0.69));
  dash.box('dark', car.width - 0.14, 0.035, 0.24, 0, y(0.245), at(0.7));
  dash.box('dark', 0.34, 0.05, 0.12, wheelX, y(0.215), at(0.64));
  for (const dx of [-0.075, 0.075]) {
    dash.add(new PlaneGeometry(0.09, 0.045), 'glass', place(wheelX + dx, y(0.215), at(0.579)));
    dash.ring('silver', 0.034, 0.004, place(wheelX + dx, y(0.215), at(0.576)), 16);
    dash.box('red', 0.006, 0.032, 0.004, wheelX + dx - 0.008, y(0.213), at(0.577), 0, 0, 0.7);
  }
  for (const x of [-0.5, -0.2, 0.62]) dash.box('tyre', 0.13, 0.05, 0.02, x, y(0.33), at(0.575));
  dash.box('tyre', car.width - 0.2, 0.05, 0.1, 0, y(0.265), at(0.84));
  dash.box('dark', 0.6, 0.012, 0.02, wheelX - 0.05, y(0.232), at(0.84), 0, 0, 0.04);
  dash.box('dark', 0.54, 0.012, 0.02, -0.3, y(0.234), at(0.84), 0, 0, 0.03);
  const nose = car.wheelbase + car.frontOverhang - eye.ahead;
  const bonnet = new BoxGeometry(car.width - 0.12, 0.04, nose - 0.9, 6, 1, 3);
  const p = bonnet.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const across = p.getX(i) / (half - 0.06);
    const along = -p.getZ(i) / ((nose - 0.9) / 2);
    p.setY(i, p.getY(i) - across ** 4 * 0.07 - Math.max(0, along) * 0.17);
    if (along > 0) p.setX(i, p.getX(i) * (1 - along * 0.12));
  }
  dash.add(bonnet, paint, place(0, y(0.36), at((nose + 0.9) / 2)));
  for (const s of [-1, 1]) {
    dash.box('interior', 0.09, 0.08, 0.95, s * (half - 0.05), y(0.29), at(0.15));
    dash.box('dark', 0.05, 0.5, 0.95, s * (half - 0.04), y(0.58), at(0.15));
  }

  // Clutch, brake and accelerator under the dashboard, and the gear lever beside the driver.
  for (const [dx, w, h] of [[-0.17, 0.07, 0.07], [-0.02, 0.08, 0.07], [0.12, 0.045, 0.14]]) {
    dash.box('silver', w, h, 0.02, wheelX + dx, 0.34, at(0.72), -0.5);
    dash.bar('dark', [wheelX + dx, 0.34, at(0.73)], [wheelX + dx, 0.5, at(0.84)], 0.022);
  }
  dash.box('dark', 0.16, 0.06, 0.2, 0, 0.42, at(0.42));
  dash.bar('silver', [0, 0.44, at(0.43)], [0, 0.62, at(0.36)], 0.022);
  dash.ball('tyre', 0.036, 0, 0.635, at(0.354));

  const frame = new Parts();
  for (const s of [-1, 1]) {
    // Thin, so that it hides little: the right one stands where the mirror and oncoming traffic are.
    frame.bar('tealDeep', [s * (half - 0.03), y(0.22), at(0.78)], [s * (half - 0.16), y(-0.34), at(0.2)], 0.025);
    frame.bar('dark', [s * (half - 0.05), y(0.25), at(-0.2)], [s * (half - 0.12), y(-0.34), at(-0.22)], 0.09);
    frame.box(paint, 0.21, 0.135, 0.07, s * (half + 0.09), y(0.155), at(0.75), 0, -s * 0.3);
  }
  frame.box('dark', car.width - 0.26, 0.07, 0.14, 0, y(-0.36), at(0.18));
  frame.box('dark', 0.2, 0.075, 0.03, 0.02, y(-0.17), at(0.52), 0, 0.5);
  frame.box('dark', 0.015, 0.16, 0.015, 0.02, y(-0.27), at(0.52));

  const cabin = new Group();
  cabin.name = 'cabin';
  cabin.add(dash.mesh('dash'), frame.mesh('frame'));

  const wheel = new Parts();
  wheel.ring('tyre', 0.165, 0.018, place(0, 0, 0), 24);
  wheel.box('tyre', 0.33, 0.028, 0.022, 0, -0.012, 0);
  wheel.box('tyre', 0.034, 0.16, 0.022, 0, -0.085, 0);
  wheel.box('interior', 0.12, 0.08, 0.035, 0, -0.008, 0.008);
  const column = new Group();
  column.position.set(wheelX, y(0.34), at(0.49));
  column.rotation.x = -0.36;
  const steering = wheel.mesh('wheel');
  column.add(steering);
  cabin.add(column);

  // Sky, grass and road for as long as no camera fills the glass.
  const glass = new MeshBasicMaterial({ vertexColors: true, fog: false });
  const mirror = (w: number, h: number, x: number, below: number, d: number, turn: number): Mesh => {
    const mesh = new Mesh(mirrorPicture().scale(w / 2, h / 2, 1), glass);
    mesh.position.set(x, y(below), at(d));
    mesh.rotation.y = turn;
    cabin.add(mesh);
    return mesh;
  };
  const mirrors: CabinMirrors = {
    inside: mirror(0.18, 0.062, 0.02 + Math.sin(0.5) * 0.017, -0.17, 0.52 - Math.cos(0.5) * 0.017, 0.5),
    left: mirror(0.18, 0.11, -half - 0.09 + Math.sin(0.3) * 0.037, 0.155, 0.75 - Math.cos(0.3) * 0.037, 0.3),
    right: mirror(0.18, 0.11, half + 0.09 - Math.sin(0.3) * 0.037, 0.155, 0.75 - Math.cos(0.3) * 0.037, -0.3),
  };
  cabin.userData.wheel = steering;
  cabin.userData.mirrors = mirrors;
  return cabin;
}
