/** The train: an engine and two coaches as low blocks, 40 m, its front toward -z. */
import { Group } from 'three';
import { Parts, type ModelColour } from '../kit.ts';

export function makeTrain(): Group {
  const parts = new Parts();
  /** One vehicle of the train from `front` to `back`, z. */
  const car = (colour: ModelColour, front: number, back: number) => {
    const length = back - front;
    const mid = (front + back) / 2;
    parts.box('tyre', 2.4, 0.6, length - 1, 0, 0.5, mid);
    parts.box(colour, 3, 2.4, length, 0, 2, mid);
    parts.box('cream', 3.04, 0.2, length, 0, 1.5, mid);
    parts.box('silver', 2.6, 0.25, length - 0.4, 0, 3.32, mid);
    for (let z = front + 1.5; z < back - 1; z += 2) parts.box('glass', 3.06, 0.7, 1.1, 0, 2.45, z);
  };
  car('maroon', -20, -8.4);
  parts.box('glass', 2.4, 0.8, 0.1, 0, 2.5, -20);
  parts.box('lamp', 0.5, 0.3, 0.1, 0, 1.4, -20.02);
  car('blue', -7.6, 6);
  car('blue', 6.8, 20);
  return new Group().add(parts.mesh('train'));
}
