/**
 * The only WebGLRenderer: pixel cap, frame pacing and warm-up and warm-up. Call `frame` once per screen refresh and draw when it says so.
 */
import { type Camera, type Material, type Mesh, type Object3D, type Scene, WebGLRenderer, type WebGLRenderTarget } from 'three';
import { createGovernor, pixelRatio, type Quality, refreshTime } from './quality.ts';

export { chooseEvery, pixelRatio, refreshTime, type Quality } from './quality.ts';

/** Refresh gaps read before the pacing is chosen. */
const GAPS = 60;
/** Frames of script time kept for the 90 Hz choice. */
const WORKS = 60;

/** Where a small view goes, in CSS pixels of the page, as `getBoundingClientRect` gives it. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A mirror's render target and camera, for warm-up. */
export interface TargetView {
  target: WebGLRenderTarget;
  camera: Camera;
}

interface RendererOptions {
  /** Pixel ratio ceiling saved from an earlier visit. */
  ratio?: number;
  /** True when the graphics context is lost: pause. False when it is back: restart the scene. */
  onContext?: (lost: boolean) => void;
}

export interface RenderStats {
  calls: number;
  triangles: number;
  programs: number;
  geometries: number;
}

export function createRenderer(canvas: HTMLCanvasElement, quality: Quality = 'medium', options: RendererOptions = {}) {
  // Antialiasing needs a new canvas, so a level lowered later keeps it until reload.
  const renderer = new WebGLRenderer({ canvas, antialias: quality !== 'low' });
  renderer.debug.checkShaderErrors = !import.meta.env.PROD;
  const governor = createGovernor(quality, options.ratio);
  const gaps = new Float64Array(GAPS);
  const works = new Float64Array(WORKS);
  let gapCount = 0;
  let workCount = 0;
  let last = -1;
  let lastDrawn = -1;
  let frameStart = -1;
  let tick = 0;
  let lost = false;
  let width = 1;
  let height = 1;
  let left = 0;
  let top = 0;
  let ratio = 1;
  let mirrorNow = false;
  let insetNow = false;
  let insetBefore = false;

  function apply(): void {
    ratio = Math.min(pixelRatio(window.devicePixelRatio, width, height, governor.quality), governor.ratio);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
  }

  function resize(w: number, h: number): void {
    width = w;
    height = h;
    ({ left, top } = canvas.getBoundingClientRect());
    apply();
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lost = true;
    options.onContext?.(true);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    governor.dropToLow();
    apply();
    options.onContext?.(false);
  });

  /** `now` is the animation frame time. False: skip this refresh, before reading the timer. */
  function frame(now: number): boolean {
    if (gapCount < GAPS && last >= 0) {
      gaps[gapCount++] = now - last;
      if (gapCount === GAPS) governor.setRefresh(refreshTime(gaps));
    }
    last = now;
    if (lost || ++tick % governor.every !== 0) return false;
    if (lastDrawn >= 0 && governor.push(now - lastDrawn, ratio)) apply();
    lastDrawn = frameStart = now;
    insetBefore = insetNow;
    mirrorNow = insetNow = false;
    return true;
  }

  function draw(scene: Scene, camera: Camera): void {
    renderer.render(scene, camera);
    if (frameStart >= 0) works[workCount++ % WORKS] = performance.now() - frameStart;
    frameStart = -1;
  }

  /** Call between scenes, before the loop starts again: pacing and quality may go up here only. */
  function newScene(): void {
    const enough = workCount >= WORKS;
    governor.newScene(enough ? Float64Array.from(works).sort()[Math.floor(WORKS * 0.9)] : undefined);
    workCount = 0;
    lastDrawn = -1;
    apply();
  }

  /** Runs `paint` inside `rect` of the canvas, on top of what is there. */
  function within(rect: Rect, paint: () => void): void {
    const x = rect.x - left;
    const y = height - (rect.y - top) - rect.height;
    renderer.setViewport(x, y, rect.width, rect.height);
    renderer.setScissor(x, y, rect.width, rect.height);
    renderer.setScissorTest(true);
    renderer.autoClear = false;
    renderer.clearDepth();
    paint();
    renderer.autoClear = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
  }

  /** A mirror is in this picture: the extra small view stays out of it. */
  function claimMirror(): void {
    mirrorNow = true;
  }

  /**
   * One extra small view, such as hands and feet, drawn after the main view.
   * False, and nothing drawn, while this picture has a mirror.
   */
  function inset(scene: Scene, camera: Camera, rect: Rect): boolean {
    insetNow = true;
    if (mirrorNow || lost) return false;
    within(rect, () => renderer.render(scene, camera));
    return true;
  }

  /**
   * Really draws each material once, one a frame, into every target, then the
   * whole scene twice, hidden things included, so all geometry is uploaded. Android has no parallel shader compile, so `compile`
   * alone would leave the stall to the first drive. Run behind the still picture.
   */
  async function warmUp(scene: Scene, cameras: Camera[], mirrors: TargetView[] = []): Promise<void> {
    renderer.compile(scene, cameras[0]!);
    const meshes: Mesh[] = [];
    const before = new Map<Object3D, [visible: boolean, culled: boolean]>();
    scene.traverse((o) => {
      before.set(o, [o.visible, o.frustumCulled]);
      if ((o as Mesh).isMesh) meshes.push(o as Mesh);
    });
    const passes = [{ target: null, camera: cameras[0]! }, ...mirrors];
    for (const { target, camera } of passes) {
      const seen = meshes.filter((m) => camera.layers.test(m.layers));
      const kinds = new Map(seen.map((m) => [`${(m.material as Material).uuid}:${'isInstancedMesh' in m}`, m]));
      renderer.setRenderTarget(target);
      for (const one of kinds.values()) {
        for (const mesh of meshes) mesh.visible = false;
        for (let o: Object3D | null = one; o; o = o.parent) o.visible = true;
        one.frustumCulled = false;
        renderer.render(scene, camera);
        await new Promise(requestAnimationFrame);
        renderer.setRenderTarget(target);
      }
    }
    for (const o of before.keys()) {
      o.visible = true;
      o.frustumCulled = false;
    }
    const full = [...cameras.map((camera) => ({ target: null, camera })), ...mirrors];
    for (const { target, camera } of [...full, ...full]) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    }
    for (const [o, [visible, culled]] of before) {
      o.visible = visible;
      o.frustumCulled = culled;
    }
    renderer.setRenderTarget(null);
    renderer.render(scene, cameras[0]!);
  }

  function stats(): RenderStats {
    const { render, programs, memory } = renderer.info;
    return { calls: render.calls, triangles: render.triangles, programs: programs?.length ?? 0, geometries: memory.geometries };
  }

  return {
    renderer,
    resize,
    frame,
    draw,
    newScene,
    within,
    claimMirror,
    inset,
    warmUp,
    stats,
    get every() {
      return governor.every;
    },
    get quality() {
      return governor.quality;
    },
    /** What to save on the phone for the next visit. */
    get settled() {
      return { quality: governor.quality, ratio: governor.ratio };
    },
    get pixelRatio() {
      return ratio;
    },
    /** The extra view was asked for in this picture or the last one: mirrors in the cabin hold still. */
    get insetInUse() {
      return insetNow || insetBefore;
    },
  };
}
