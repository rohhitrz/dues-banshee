/**
 * Mote shaders for the landing hero (landing-hero-3d, Requirements 5.9, 6.1, 6.4).
 *
 * Every position is computed in the vertex shader from per-point random
 * attributes and the Loop_Phase uniform. Each point's life phase is
 * `fract(aSeed + k·uPhase)` with a whole-number k, so u = 0 and u → 1 give the
 * same frame (no seam). Points fade in and out over their life, so the respawn
 * at the wrap of the life phase is invisible.
 *
 * Both shaders fade points out left of uMinScreenX, so the motes stay in the
 * right half of the hero (text column readability, design.md contrast bound).
 *
 * Attributes: aSeed (size + phase offset, 0..1), aRand (three more randoms).
 */
import { COMMON_GLSL } from "./common";

/** Shared vertex helpers: whole-number cycle count, life envelope, screen fade. */
const MOTE_VERTEX_COMMON = /* glsl */ `
attribute float aSeed;
attribute vec3 aRand;
uniform float uPhase;
uniform float uCycles;
uniform float uCycleJitter;
uniform float uPixelRatio;
uniform vec2 uSizePx;
uniform float uMinScreenX;
uniform float uScreenFade;
varying float vAlpha;
varying float vTint;

// Life phase in [0, 1): whole cycles per loop, jittered by whole numbers only.
float lifePhase() {
  float k = uCycles + floor(aRand.z * uCycleJitter);
  return fract(aSeed + k * uPhase);
}
float lifeEnvelope(float ph) {
  return smoothstep(0.0, 0.15, ph) * (1.0 - smoothstep(0.55, 1.0, ph));
}
float screenFade(vec4 clip) {
  float sx = clip.x / max(clip.w, 1e-5) * 0.5 + 0.5;
  return smoothstep(uMinScreenX, uMinScreenX + uScreenFade, sx);
}
`;

/**
 * Hem motes, in the Banshee's local frame (child of her quad, so they follow
 * her anchor, hover bob and yaw). Figure units: height 1 = uHeight metres,
 * x = 0 on her centre line. They spawn inside the dissolving hem band
 * (uSpawnY, above the gate; the robe curve of shaders/banshee.ts) and drift
 * slowly up and outward, never down.
 */
export const HEM_MOTES_VERTEX = /* glsl */ `
uniform float uHeight;
uniform vec2 uSpawnY;
uniform vec2 uRise;
uniform float uSpread;
uniform float uDepthSpread;
uniform float uAlpha;
${MOTE_VERTEX_COMMON}
void main() {
  float ph = lifePhase();

  // Spawn on the hem: same centre-line curve and half-width as the robe SDF.
  float y0 = mix(uSpawnY.x, uSpawnY.y, aRand.x);
  float t = clamp((0.74 - y0) / 0.74, 0.0, 1.0);
  float cx = -0.24 * t * t;
  float hw = 0.06 + 0.13 * pow(smoothstep(0.28, 1.0, t), 1.4);
  float side = aRand.y * 2.0 - 1.0;
  float x0 = cx + side * hw;

  // Drift: up, outward from the centre line, with a slow sideways sway.
  float lift = mix(uRise.x, uRise.y, fract(aSeed * 7.31 + aRand.z));
  float x = x0 + side * uSpread * ph + 0.008 * sin(6.2831853 * (ph + aSeed));
  float y = y0 + lift * ph;
  float z = (aRand.z - 0.5) * uDepthSpread;

  vec4 mv = modelViewMatrix * vec4(x * uHeight, y * uHeight, z, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = mix(uSizePx.x, uSizePx.y, aSeed) * uPixelRatio;

  // Brighter near the hem, varied per point, never a uniform blob.
  float a = lifeEnvelope(ph) * mix(0.35, 1.0, fract(aSeed * 3.7 + aRand.x));
  vAlpha = uAlpha * a * screenFade(gl_Position);
  vTint = aRand.y;
}
`;

/**
 * Event motes, in world space at the Hero_Tombstone base (the Points object
 * follows the tombstone's rise). Ember while it flares, spectral while it
 * resurrects; invisible when both uniforms are 0. The wail ring brightens them
 * as it passes (task 2.4 adds the rest of the ring).
 */
export const EVENT_MOTES_VERTEX = /* glsl */ `
uniform float uStoneHeight;
uniform vec2 uRise;
uniform float uSpread;
uniform float uFlare;
uniform float uResurrect;
uniform float uAlpha;
uniform vec2 uRingCenter;
uniform float uRingRadius;
uniform float uRingStrength;
uniform float uRingWidth;
${MOTE_VERTEX_COMMON}
void main() {
  float ph = lifePhase();
  float side = aRand.x * 2.0 - 1.0;
  float x = side * uSpread * (0.6 + 0.4 * ph) + 0.04 * sin(6.2831853 * (ph + aSeed));
  float y = uStoneHeight * mix(0.55, 1.0, aRand.y) + mix(uRise.x, uRise.y, aRand.z) * ph;
  float z = (fract(aSeed * 5.13) - 0.5) * 0.2;

  vec4 world = modelMatrix * vec4(x, y, z, 1.0);
  float dist = length(world.xz - uRingCenter);
  // exp(-pow((dist - r) / w, 2)), squared by hand: GLSL pow() is undefined for a negative base.
  float rd = (dist - uRingRadius) / uRingWidth;
  float ring = uRingStrength * exp(-rd * rd);

  float intensity = max(uFlare, uResurrect) * (1.0 + 0.5 * ring);
  vec4 clip = projectionMatrix * viewMatrix * world;
  gl_Position = intensity > 0.0 ? clip : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = mix(uSizePx.x, uSizePx.y, aSeed) * uPixelRatio;
  vAlpha = uAlpha * intensity * lifeEnvelope(ph) * screenFade(clip);
  vTint = uResurrect;
}
`;

/**
 * Soft round point (Gaussian falloff), additive. vTint mixes uColorA → uColorB. The radial
 * gradient ends with the 1/255 dither (Requirement 5.12).
 */
export const MOTES_FRAGMENT = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uTintMax;
varying float vAlpha;
varying float vTint;
${COMMON_GLSL}
void main() {
  float d = length(gl_PointCoord - 0.5);
  // Round soft falloff (Gaussian), zero before the point edge.
  float a = exp(-d * d * 14.0) * (1.0 - smoothstep(0.42, 0.5, d)) * vAlpha;
  if (a <= 0.0) discard;
  vec3 col = mix(uColorA, uColorB, vTint * uTintMax);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
  gl_FragColor.rgb += dither255(gl_FragCoord.xy);
}
`;
