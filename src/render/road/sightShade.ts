/**
 * Marks the road the driver cannot see, light blue with stripes. It only shows `SightState.cells` of
 * the simulation; nothing about sight is worked out here.
 *
 * The road mesh carries `roadUv`: x is 0 at the left paved edge and 1 at the
 * right, facing increasing station; y is metres along the piece from its near end.
 */
import { DataTexture, MeshLambertMaterial, RedFormat, UnsignedByteType, Vector2 } from 'three';
import { CELL_COLUMNS, CELL_ROWS, ROW_LENGTH, SIGHT_MAX } from '../../sim/sight.ts';
import type { SightState } from '../../sim/types.ts';
import type { PathPiece } from '../../sim/path.ts';

/** The simulation looks no further than this many rows, so it says nothing about the road past them. */
export const LOOKED = Math.floor(SIGHT_MAX / ROW_LENGTH);

export function createSightShade() {
  const data = new Uint8Array(CELL_COLUMNS * CELL_ROWS).fill(255);
  const texture = new DataTexture(data, CELL_COLUMNS, CELL_ROWS, RedFormat, UnsignedByteType);
  texture.needsUpdate = true;
  const shared = { uSight: { value: texture }, uFrom: { value: 0 }, uRow: { value: 1 } };

  /** Lambert material for one path piece. All of them compile to one program. */
  function material(piece: PathPiece, lines = false): MeshLambertMaterial {
    const uPiece = { value: new Vector2(piece.rev ? piece.start + piece.road.length : piece.start, piece.rev ? -1 : 1) };
    const m = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    if (lines) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = -2;
      m.polygonOffsetUnits = -2;
    }
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, { uPiece });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 roadUv;\nvarying vec2 vRoad;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = roadUv;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform sampler2D uSight;
uniform float uFrom;
uniform float uRow;
uniform vec2 uPiece;
varying vec2 vRoad;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float row = floor((uPiece.x + uPiece.y * vRoad.y - uFrom) / uRow);
float across = uPiece.y > 0.0 ? vRoad.x : 1.0 - vRoad.x;
int column = int(clamp(floor(across * ${CELL_COLUMNS}.0), 0.0, ${CELL_COLUMNS - 1}.0));
// Behind the window is behind the car. Road past what was looked at is left plain: a town street
// that the drive comes back along later lies on this one, and would be shaded over it.
float seen = row < 0.0 || row >= ${Math.min(LOOKED, CELL_ROWS)}.0 ? 1.0 : texelFetch(uSight, ivec2(column, int(row)), 0).r;
// Hidden road is light blue with diagonal lines.
float stripe = step(0.6, fract((gl_FragCoord.x + gl_FragCoord.y) / 14.0));
vec3 hidden = mix(vec3(0.16, 0.34, 0.52), vec3(0.42, 0.62, 0.76), stripe);
diffuseColor.rgb = mix(hidden, diffuseColor.rgb, mix(0.2, 1.0, seen));`,
        );
    };
    m.customProgramCacheKey = () => 'road-sight';
    return m;
  }

  /** Copies the cells into the texture's own bytes, only when they changed. */
  function update(sight: SightState): void {
    let changed = shared.uFrom.value !== sight.from;
    for (let i = 0; i < data.length; i++) {
      const value = sight.cells[i] ? 255 : 0;
      if (data[i] !== value) {
        data[i] = value;
        changed = true;
      }
    }
    if (!changed) return;
    shared.uFrom.value = sight.from;
    shared.uRow.value = sight.rowLength;
    texture.needsUpdate = true;
  }

  return { material, update, texture, data };
}
