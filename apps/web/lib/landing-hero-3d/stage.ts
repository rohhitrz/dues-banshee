/**
 * Stage for the /landing hero (landing-hero-3d, Requirements 1.5, 3.2–3.8).
 * Owns the WebGLRenderer and the render loop. Reached only through the dynamic
 * `import()` in HeroCanvas, so three.js stays out of the server bundle and the
 * first client chunk.
 *
 * Every frame passes `heroTimeline(frozenPhase ?? loopPhase(t))` into one
 * preallocated HeroFrame, so the loop does not allocate. The frozen path is
 * the live path with u fixed: the loop keeps running and re-renders every
 * frame, including right after compile and after every resize.
 */
import { Color, SRGBColorSpace, WebGLRenderer } from "three";
import { ART, PALETTE } from "./art";
import { buildGraveyardScene, type GraveyardScene } from "./graveyard-scene";
import { layoutGraveyard } from "./placement";
import { heroTimeline, loopPhase, type HeroFrame } from "./timeline";

export interface StageOptions {
  canvas: HTMLCanvasElement;
  /** Frozen Loop_Phase from `?heroT` (dev only), or null for the live clock. */
  frozenPhase: number | null;
  onFirstFrame(): void;
  onContextLost(): void;
}

export interface Stage {
  dispose(): void;
}

/** Frames in the moving average that decides the pixel-ratio fallback. */
const FRAME_WINDOW = 60;

export async function createStage(opts: StageOptions): Promise<Stage> {
  const { canvas, frozenPhase, onFirstFrame, onContextLost } = opts;
  /** Reused every frame (heroTimeline writes into it). */
  const frame: HeroFrame = heroTimeline(frozenPhase ?? 0);

  let renderer: WebGLRenderer | null = null;
  let graveyard: GraveyardScene | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let intersectionObserver: IntersectionObserver | null = null;
  let listenersAttached = false;
  let disposed = false;
  let running = false;
  let intersecting = false;

  // Clock: t advances by the clamped delta only, so a paused tab or a long
  // frame delays the loop and never breaks the scene state.
  let t = 0;
  let lastTime: number | null = null;

  // 60-frame ring buffer of frame times (ms) for the one-way DPR fallback.
  const frameTimes = new Float32Array(FRAME_WINDOW);
  let frameIndex = 0;
  let frameCount = 0;
  let frameSum = 0;
  let droppedPixelRatio = false;

  const stopLoop = (): void => {
    running = false;
    lastTime = null;
    renderer?.setAnimationLoop(null);
  };

  const recordFrameTime = (ms: number): void => {
    if (droppedPixelRatio || !renderer) return;
    frameSum += ms - (frameTimes[frameIndex] ?? 0);
    frameTimes[frameIndex] = ms;
    frameIndex = (frameIndex + 1) % FRAME_WINDOW;
    if (frameCount < FRAME_WINDOW) frameCount += 1;
    if (frameCount === FRAME_WINDOW && frameSum / FRAME_WINDOW > ART.slowFrameMs) {
      droppedPixelRatio = true;
      renderer.setPixelRatio(ART.slowPixelRatio);
      graveyard?.setPixelRatio(ART.slowPixelRatio);
      const { width, height } = canvas.getBoundingClientRect();
      if (width > 0 && height > 0) renderer.setSize(width, height, false);
    }
  };

  const tick = (): void => {
    if (disposed || !renderer || !graveyard) return;
    try {
      const now = performance.now();
      if (lastTime !== null) {
        const dtMs = now - lastTime;
        t += Math.min(dtMs / 1000, ART.maxFrameDelta);
        recordFrameTime(dtMs);
      }
      lastTime = now;
      renderFrame();
    } catch {
      stopLoop();
      dispose();
      onContextLost();
    }
  };

  /**
   * The one render path, live and frozen alike: timeline at u (frozen or from
   * the clock) → scene update → render. Called by every tick, after compile
   * and after every resize (setSize clears the drawing buffer).
   */
  const renderFrame = (): void => {
    if (!renderer || !graveyard) return;
    heroTimeline(frozenPhase ?? loopPhase(t), frame);
    graveyard.update(frame);
    renderer.render(graveyard.scene, graveyard.camera);
  };
  let compiled = false;
  const syncLoop = (): void => {
    if (disposed || !renderer) return;
    const shouldRun = intersecting && document.visibilityState === "visible";
    if (shouldRun && !running) {
      running = true;
      lastTime = null;
      renderer.setAnimationLoop(tick);
    } else if (!shouldRun && running) {
      stopLoop();
    }
  };

  const resize = (width: number, height: number): void => {
    if (!renderer || !graveyard || width <= 0 || height <= 0) return;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    graveyard.camera.aspect = aspect;
    graveyard.camera.updateProjectionMatrix();
    graveyard.resize(aspect);
    // Redraw at once so the cleared buffer never shows, frozen or live.
    if (compiled && !disposed) renderFrame();
  };

  const onVisibilityChange = (): void => syncLoop();

  const onLost = (event: Event): void => {
    event.preventDefault();
    stopLoop();
    onContextLost();
  };

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    stopLoop();
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
    if (listenersAttached) {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("webglcontextlost", onLost);
    }
    graveyard?.dispose();
    renderer?.dispose();
    resizeObserver = null;
    intersectionObserver = null;
    graveyard = null;
    renderer = null;
  }

  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "default",
    });
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.setClearColor(new Color(PALETTE.night), 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ART.maxPixelRatio));

    canvas.addEventListener("webglcontextlost", onLost);
    document.addEventListener("visibilitychange", onVisibilityChange);
    listenersAttached = true;

    graveyard = buildGraveyardScene(layoutGraveyard(ART.seed), ART);
    graveyard.setPixelRatio(renderer.getPixelRatio());

    const box = canvas.getBoundingClientRect();
    resize(box.width, box.height);

    await renderer.compileAsync(graveyard.scene, graveyard.camera);
    // A cleanup or a lost context during compile wins over the first frame.
    if (disposed || !renderer || !graveyard) return { dispose };

    compiled = true;
    // Re-measure: the box can change while compiling. Then the first frame at
    // the start phase (t = 0, or the frozen phase), through the same path.
    const compiledBox = canvas.getBoundingClientRect();
    resize(compiledBox.width, compiledBox.height);
    renderFrame();

    if (process.env.NODE_ENV !== "production") {
      const { calls, triangles } = renderer.info.render;
      console.info(`[landing-hero-3d] draw calls: ${calls}, triangles: ${triangles}`);
    }

    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      resize(entry.contentRect.width, entry.contentRect.height);
    });
    resizeObserver.observe(canvas);

    intersectionObserver = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      intersecting = entry.isIntersecting;
      syncLoop();
    });
    intersectionObserver.observe(canvas);

    onFirstFrame();
  } catch (error) {
    dispose();
    throw error;
  }

  return { dispose };
}
