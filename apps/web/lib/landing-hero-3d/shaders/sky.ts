/**
 * Sky and moon-ray shaders for the landing hero (landing-hero-3d, Requirement 5.3).
 */
import { COMMON_GLSL } from "./common";
import { NOISE_GLSL } from "./noise";

/** Back-side sphere around the camera: night gradient, 4-octave clouds, moon disc + halo. */
export const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDir = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
  gl_Position.z = gl_Position.w; // on the far plane
}
`;

export const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uCloudDark;
uniform vec3 uCloudLit;
uniform vec3 uMoonlight;
uniform vec3 uMoonDir;
uniform float uMoonR;
uniform float uHaloR;
uniform float uHaloStrength;
uniform float uCloudCover;
uniform vec2 uDrift;
varying vec3 vDir;
${COMMON_GLSL}
${NOISE_GLSL}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.5, h));

  float ang = acos(clamp(dot(d, uMoonDir), -1.0, 1.0));
  float halo = exp(-ang / (uHaloR * 0.3));
  float inner = exp(-ang / (uMoonR * 0.7));

  // Clouds on a virtual plane above the camera, 4 octaves.
  vec2 cp = d.xz / (max(h, 0.0) + 0.18) * 0.9 + uDrift;
  float c = fbm(cp * 1.2, 4);
  float cloud = smoothstep(uCloudCover, uCloudCover + 0.3, c) * smoothstep(-0.02, 0.12, h);
  vec3 cloudCol = mix(uCloudDark, uCloudLit, clamp(halo * 1.4, 0.0, 1.0));
  col = mix(col, cloudCol, cloud * 0.7);

  col += uMoonlight * (halo * uHaloStrength + inner * uHaloStrength * 0.8) * (1.0 - 0.6 * cloud);

  // Moon disc: limb darkening and faint low-contrast mottling.
  float disc = 1.0 - smoothstep(uMoonR * 0.96, uMoonR, ang);
  float r = clamp(ang / uMoonR, 0.0, 1.0);
  float limb = sqrt(max(1.0 - r * r, 0.0));
  float mottle = 0.94 + 0.06 * fbm((d.xy - uMoonDir.xy) * 40.0, 3);
  col = mix(col, uMoonlight * mottle * (0.8 + 0.2 * limb), disc * (1.0 - 0.5 * cloud));

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += dither255(gl_FragCoord.xy);
}
`;

/**
 * Moon rays: quads given directly in screen fractions (position.xy in [0, 1],
 * position.z = per-ray seed), drawn on the far plane so every object occludes
 * them. uv.x runs across a ray, uv.y from the apex (0) to the base (1).
 */
export const RAYS_VERTEX = /* glsl */ `
varying vec2 vUv;
varying float vSeed;
void main() {
  vUv = uv;
  vSeed = position.z;
  gl_Position = vec4(position.xy * 2.0 - 1.0, 0.9999, 1.0);
}
`;

export const RAYS_FRAGMENT = /* glsl */ `
uniform vec3 uMoonlight;
uniform float uMaxAlpha;
uniform float uDriftScalar;
varying vec2 vUv;
varying float vSeed;
${COMMON_GLSL}
${NOISE_GLSL}
void main() {
  float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float edge = smoothstep(0.0, 0.7, across);
  float along = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
  float streak = 0.45 + 0.55 * vnoise(vec2(vUv.x * 9.0 + vSeed * 17.0, vUv.y * 1.5 + uDriftScalar));
  float a = clamp(uMaxAlpha * edge * along * streak + dither255(gl_FragCoord.xy), 0.0, 1.0);
  gl_FragColor = vec4(uMoonlight, a);
  #include <colorspace_fragment>
}
`;
