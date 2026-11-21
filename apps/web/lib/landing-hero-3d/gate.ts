/**
 * Live-render gate for the /landing hero (landing-hero-3d, Requirement 2).
 * Three-free on purpose: HeroCanvas imports this statically, and three.js
 * must only be reached through the dynamic import of the Stage.
 */

export interface GateInput {
  webgl: boolean;
  reducedMotion: boolean;
  width: number;
}

/** Narrowest viewport (CSS px) that gets the live render. */
export const MIN_LIVE_WIDTH = 768;

/** True only with WebGL, no reduced-motion preference and a wide viewport. */
export function shouldRenderLive({ webgl, reducedMotion, width }: GateInput): boolean {
  return webgl && !reducedMotion && width >= MIN_LIVE_WIDTH;
}

/**
 * WebGL2 only: three r187's WebGLRenderer needs it. Frees the probe context
 * at once so it does not count against the browser's context limit.
 */
export function detectWebGL2(): boolean {
  try {
    if (typeof document === "undefined") return false;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
