import { type BufferAttribute, Color, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { stage } from '../../src/render/questionPicture.ts';
import { ROAD_COLOURS } from '../../src/render/road/roadMesh.ts';
import type { Question } from '../../src/friends/questions.ts';

/** Every colour of the ground of a question's picture. */
function groundColours(n: number): Set<number> {
  const { scene } = stage({ n, picture: {} } as unknown as Question);
  const ground = scene.getObjectByName('ground') as Mesh;
  const colour = ground.geometry.getAttribute('color') as BufferAttribute;
  const tint = new Color();
  return new Set(Array.from({ length: colour.count }, (_, i) => tint.fromBufferAttribute(colour, i).getHex()));
}

describe('question pictures', () => {
  it.each([1, 22])('paint the road of question %i like the driving road', (n) => {
    const found = groundColours(n);
    expect(found).toContain(ROAD_COLOURS.asphalt);
    expect(found).toContain(ROAD_COLOURS.shoulder);
    // The old tan road and its red edges.
    expect(found).not.toContain(0xa0968a);
    expect(found).not.toContain(0xcf7a50);
  });
});
