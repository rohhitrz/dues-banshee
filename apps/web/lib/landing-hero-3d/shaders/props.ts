/**
 * Ground, stone (graves + hero tombstone) and glow-sprite shaders for the landing hero
 * (landing-hero-3d, Requirement 5.5). No lights: shading is shader maths only.
 */
import { COMMON_GLSL } from "./common";
import { HEIGHT_FOG_GLSL } from "./fog";
import { NOISE_GLSL } from "./noise";

const WORLD_VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vViewDepth;
varying float vLocalY;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vLocalY = position.y;
  vec4 mv = viewMatrix * world;
  vViewDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

/** WORLD_VERTEX plus the clip position, divided per fragment for the screen-x fade. */
export const GROUND_VERTEX = WORLD_VERTEX.replace("varying float vLocalY;", "varying float vLocalY;\nvarying vec4 vClip;").replace(
  "gl_Position = projectionMatrix * mv;",
  "gl_Position = projectionMatrix * mv;\n  vClip = gl_Position;",
);

/**
 * Dark ground with low-contrast fbm patches (static), plus the wail ring as a
 * soft spectral band sweeping across it (after the fog, so it reads through
 * it), faded out left of uMinScreenX (text column).
 */
export const GROUND_FRAGMENT = /* glsl */ `
uniform vec3 uDark;
uniform vec3 uLight;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uSpectral;
uniform vec2 uRingCenter;
uniform float uRingRadius;
uniform float uRingStrength;
uniform float uRingWidth;
uniform float uRingTintMax;
uniform float uMinScreenX;
varying vec3 vWorld;
varying vec4 vClip;
varying vec3 vNormalW;
varying float vViewDepth;
varying float vLocalY;
${COMMON_GLSL}
${NOISE_GLSL}
${HEIGHT_FOG_GLSL}
void main() {
  vec2 p = vWorld.xz;
  float n = fbm(p * 0.35, 3) * 0.8 + vnoise(p * 2.1) * 0.2;
  vec3 col = mix(uDark, uLight, n);
  col = mix(col, uFogColor, heightFogFactor(vViewDepth, vWorld.y, uFogDensity));
  // exp(-pow((dist - r) / w, 2)), squared by hand (pow() is undefined for a negative base).
  float rd = (length(vWorld.xz - uRingCenter) - uRingRadius) / uRingWidth;
  float sx = vClip.x / max(vClip.w, 1e-5) * 0.5 + 0.5;
  float ring = uRingStrength * exp(-rd * rd) * smoothstep(uMinScreenX - 0.05, uMinScreenX + 0.05, sx);
  col = mix(col, uSpectral, ring * uRingTintMax);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += dither255(gl_FragCoord.xy);
}
`;

/**
 * Stone shading for the graves (InstancedMesh) and the hero tombstone (one mesh).
 * vLocal is the unit tombstone position (x ±0.3, y 0..1, arch centre (0, 0.7)
 * radius 0.3); vScreenX is the screen x fraction (0 left, 1 right).
 */
export const STONE_VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;
varying float vViewDepth;
varying float vScreenX;
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  #endif
  vec4 world = m * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(m) * normal);
  vLocal = position;
  vec4 mv = viewMatrix * world;
  vViewDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
  vScreenX = gl_Position.x / gl_Position.w * 0.5 + 0.5;
}
`;

/**
 * Backlit stone: vertical gradient (dark base), ground-contact darkening,
 * subtle grain, a faint moonlight highlight on the moon-side top edge. Left of
 * uDimX (the text column) the highlight is off and the stone is dimmed.
 */
export const STONE_FRAGMENT = /* glsl */ `
uniform vec3 uStone;
uniform vec3 uMoonlight;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uBaseShade;
uniform float uTopShade;
uniform float uContactH;
uniform float uContactDark;
uniform float uEdgeHighlight;
uniform float uGrain;
uniform float uDimX;
uniform float uLeftDim;
uniform vec3 uEmissive;
uniform float uEmissiveStrength;
// Share of the height fog removed (hero tombstone while it resurrects; 0 on the graves).
uniform float uFogCut;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;
varying float vViewDepth;
varying float vScreenX;
${COMMON_GLSL}
${NOISE_GLSL}
${HEIGHT_FOG_GLSL}
void main() {
  vec3 n = normalize(vNormalW);
  float y = clamp(vLocal.y, 0.0, 1.0);
  float shade = mix(uBaseShade, uTopShade, smoothstep(0.0, 1.0, y));
  shade *= 1.0 + 0.3 * max(n.y, 0.0) + 0.2 * max(n.x, 0.0);
  float contact = 1.0 - uContactDark * (1.0 - smoothstep(0.0, uContactH, y));
  float g = fbm(vLocal.xy * vec2(9.0, 7.0) + vWorld.xz * 1.7, 3) * 0.6 + vnoise(vLocal.xy * 40.0 + vWorld.xz) * 0.4;
  float grain = 1.0 + uGrain * (g - 0.5) * 2.0;
  vec3 col = uStone * shade * contact * grain;

  float right = smoothstep(uDimX - 0.05, uDimX + 0.05, vScreenX);
  vec2 q = vLocal.xy;
  float dEdge = q.y > 0.7 ? 0.3 - length(q - vec2(0.0, 0.7)) : 0.3 - abs(q.x);
  float edge = 1.0 - smoothstep(0.0, 0.045, dEdge);
  float moonSide = smoothstep(-0.05, 0.22, q.x) * smoothstep(0.62, 0.95, q.y);
  col += uMoonlight * uStone * uEdgeHighlight * edge * moonSide * right;
  col *= mix(uLeftDim, 1.0, right);

  // Signature moment (hero tombstone only; 0 on the graves): an inner glow that
  // is stronger toward the top and along the edge, never a flat fill.
  float glow = (0.25 + 0.55 * smoothstep(0.1, 1.0, y) + 0.6 * edge) * (0.85 + 0.15 * grain);
  col += uEmissive * uEmissiveStrength * glow * right;

  col = mix(col, uFogColor, heightFogFactor(vViewDepth, vWorld.y, uFogDensity) * (1.0 - uFogCut));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += dither255(gl_FragCoord.xy);
}
`;

/** Soft additive glow quad (candle, eye glow). uStretch.y > 1 squashes it vertically. */
export const GLOW_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const GLOW_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uCoreColor;
uniform float uIntensity;
uniform float uCore;
uniform vec2 uStretch;
// Gaussian falloff (12 for the candle; higher keeps big, bright sprites from showing a rim).
uniform float uFalloff;
varying vec2 vUv;
${COMMON_GLSL}
void main() {
  vec2 q = (vUv - 0.5) * uStretch;
  float r2 = dot(q, q);
  float glow = exp(-r2 * uFalloff);
  float core = exp(-r2 * 140.0) * uCore;
  float edge = 1.0 - smoothstep(0.12, 0.25, r2); // zero before the quad edge, no visible rim
  vec3 col = (uColor * glow + uCoreColor * core) * uIntensity * edge;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = max(gl_FragColor.rgb + dither255(gl_FragCoord.xy) * step(0.002, glow * edge), 0.0);
}
`;
