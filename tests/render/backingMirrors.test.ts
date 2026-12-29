import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Scene } from 'three';
import { expect, test } from 'vitest';
import { createMirrors } from '../../src/render/player/mirrors.ts';
import type { ActorState } from '../../src/sim/types.ts';

// Backing, the next car stands beside and behind: the side mirrors have to show it, not the own side only.
test('a side mirror sees wider while backing', () => {
  const material = new MeshBasicMaterial();
  const car = new Group();
  car.add(new Mesh(new BoxGeometry(1.7, 1.5, 3.6), material));
  const glass = new Mesh(new PlaneGeometry(0.2, 0.12), material);
  glass.position.set(0.9, 1, -0.7);
  const cabin = new Group();
  cabin.userData.mirrors = { right: glass };
  const beside = new Mesh(new BoxGeometry(0.4, 0.4, 0.4), material);
  const renderer = { quality: 'medium', insetInUse: false, claimMirror() {}, renderer: {} };
  const mirrors = createMirrors({ renderer: renderer as never, scene: new Scene(), car, cabin, others: [{ id: 'next', model: beside }] });
  // Four metres to the right of the middle, four behind the glass.
  const actors = [{ x: 4.2, y: 0, z: 3.3, visible: true } as ActorState];

  mirrors.prepare(0, actors, {}, false, false);
  expect(mirrors.shows('rightMirror')).toEqual([]);
  mirrors.prepare(200, actors, {}, false, true);
  expect(mirrors.shows('rightMirror')).toEqual(['next']);
});
