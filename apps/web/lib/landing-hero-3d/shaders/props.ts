/**
 * Ground, hero tombstone and glow-sprite shaders for the landing hero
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

export const GROUND_VERTEX = WORLD_VERTEX;

/** Dark ground with low-contrast fbm patches; uTreadmillZ offsets the pattern (task 2). */
export const GROUND_FRAGMENT = /* glsl */ `
uniform vec3 uDark;
uniform vec3 uLight;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTreadmillZ;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vViewDepth;
varying float vLocalY;
${COMMON_GLSL}
${NOISE_GLSL}
${HEIGHT_FOG_GLSL}
void main() {
  vec2 p = vec2(vWorld.x, vWorld.z + uTreadmillZ);
  float n = fbm(p * 0.35, 3) * 0.8 + vnoise(p * 2.1) * 0.2;
  vec3 col = mix(uDark, uLight, n);
  col = mix(col, uFogColor, heightFogFactor(vViewDepth, vWorld.y, uFogDensity));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += dither255(gl_FragCoord.xy);
}
`;

export const HERO_TOMBSTONE_VERTEX = WORLD_VERTEX;

/** Bone stone, lit from behind-right by the moon (top and moon-side faces brighter). */
export const HERO_TOMBSTONE_FRAGMENT = /* glsl */ `
uniform vec3 uBone;
uniform vec3 uMoonDirW;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vViewDepth;
varying float vLocalY;
${COMMON_GLSL}
${NOISE_GLSL}
${HEIGHT_FOG_GLSL}
void main() {
  vec3 n = normalize(vNormalW);
  float lit = 0.18 + 0.3 * max(n.y, 0.0) + 0.35 * max(dot(n, uMoonDirW), 0.0);
  float base = 0.55 + 0.45 * smoothstep(0.0, 0.7, vLocalY);
  float grain = 0.9 + 0.1 * vnoise(vWorld.xy * 22.0);
  vec3 col = uBone * lit * base * grain;
  col = mix(col, uFogColor, heightFogFactor(vViewDepth, vWorld.y, uFogDensity));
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
varying vec2 vUv;
${COMMON_GLSL}
void main() {
  vec2 q = (vUv - 0.5) * uStretch;
  float r2 = dot(q, q);
  float glow = exp(-r2 * 12.0);
  float core = exp(-r2 * 140.0) * uCore;
  float edge = 1.0 - smoothstep(0.2, 0.25, r2); // zero before the quad edge
  vec3 col = (uColor * glow + uCoreColor * core) * uIntensity * edge;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = max(gl_FragColor.rgb + dither255(gl_FragCoord.xy) * step(0.002, glow * edge), 0.0);
}
`;
