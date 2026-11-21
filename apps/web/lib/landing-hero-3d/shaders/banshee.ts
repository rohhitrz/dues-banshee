/**
 * The Banshee ("The Herald"), landing-hero-3d Requirements 5.6 and 5.7.
 * One quad; the fragment shader draws a 2D SDF in quad space where the height
 * is 1 and x runs over ±uQuadAspect/2: hood, head, shoulders and a tapering
 * train joined by smooth unions, warped by 3-octave fbm that grows toward the
 * hem so the bottom 30 % dissolves. Faceless: the hood interior is a void with
 * two thin eye slits. No hands, no face, no mouth.
 */
import { COMMON_GLSL } from "./common";
import { NOISE_GLSL } from "./noise";

export const BANSHEE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const BANSHEE_FRAGMENT = /* glsl */ `
uniform vec3 uFill;
uniform vec3 uMoonlight;
uniform vec3 uSpectral;
uniform vec2 uMoonDir2D;
uniform float uQuadAspect;
uniform float uRimWidth;
uniform float uRimStrength;
uniform float uWarpTop;
uniform float uWarpHem;
uniform float uHemFrac;
uniform float uEye;
uniform vec2 uWarpOffset;
varying vec2 vUv;
${COMMON_GLSL}
${NOISE_GLSL}

float sdCircle(vec2 p, float r) { return length(p) - r; }
float sdEllipse(vec2 p, vec2 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-5);
}
float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// Isosceles trapezoid: half-width r1 at the bottom, r2 at the top, half-height he.
float sdTrapezoid(vec2 p, float r1, float r2, float he) {
  vec2 k1 = vec2(r2, he);
  vec2 k2 = vec2(r2 - r1, 2.0 * he);
  p.x = abs(p.x);
  vec2 ca = vec2(p.x - min(p.x, (p.y < 0.0) ? r1 : r2), abs(p.y) - he);
  vec2 cb = p - k1 + k2 * clamp(dot(k1 - p, k2) / dot(k2, k2), 0.0, 1.0);
  float s = (cb.x < 0.0 && ca.y < 0.0) ? -1.0 : 1.0;
  return s * sqrt(min(dot(ca, ca), dot(cb, cb)));
}
float smoothUnion(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float figure(vec2 p) {
  float hood = sdEllipse(p - vec2(0.0, 0.835), vec2(0.11, 0.14));
  float head = sdCircle(p - vec2(0.0, 0.82), 0.075);
  float shoulders = sdRoundBox(p - vec2(0.0, 0.68), vec2(0.17, 0.06), 0.06);
  float train = sdTrapezoid(p - vec2(0.0, 0.36), 0.07, 0.18, 0.34);
  float d = smoothUnion(hood, head, 0.02);
  d = smoothUnion(d, shoulders, 0.05);
  return smoothUnion(d, train, 0.08);
}

void main() {
  vec2 p0 = vec2((vUv.x - 0.5) * uQuadAspect, vUv.y);

  // Warp grows toward the hem.
  float hem = 1.0 - smoothstep(0.0, uHemFrac, p0.y);
  float amp = mix(uWarpTop, uWarpHem, hem);
  vec2 w = vec2(fbm(p0 * 7.0 + uWarpOffset, 3), fbm(p0 * 7.0 + vec2(5.2, 1.3) - uWarpOffset, 3)) - 0.5;
  vec2 p = p0 + w * 2.0 * amp;

  float d = figure(p);
  float aa = max(fwidth(d), 1e-4);
  float inside = 1.0 - smoothstep(-aa, aa, d);

  // Bottom 30 % dissolves into the fog.
  float dissolve = smoothstep(0.0, uHemFrac, p0.y + (fbm(p0 * 10.0 + uWarpOffset, 3) - 0.5) * 0.14);

  // Fill with a faint cloth variation around the palette fill.
  vec3 col = uFill * (0.9 + 0.2 * fbm(p * 18.0, 3));

  // Moonlight rim from the SDF edge, stronger on the moon side.
  vec2 n = vec2(dFdx(d), dFdy(d));
  n = n / max(length(n), 1e-6);
  float rim = (1.0 - smoothstep(0.0, uRimWidth, -d)) * inside;
  float side = 0.3 + 0.7 * max(dot(n, uMoonDir2D), 0.0);
  col = mix(col, uMoonlight * uRimStrength, rim * side * (1.0 - hem * 0.8));

  // Hood void (unwarped, so the slits stay crisp) and the two eye slits.
  float dVoid = sdEllipse(p0 - vec2(0.0, 0.815), vec2(0.065, 0.085));
  float inVoid = 1.0 - smoothstep(-0.006, 0.006, dVoid);
  col = mix(col, uFill * 0.2, inVoid);
  vec2 q = vec2(abs(p0.x) - 0.026, p0.y - 0.808);
  float slit = 1.0 - smoothstep(0.0, 0.004, sdEllipse(q, vec2(0.018, 0.0038)));
  col += uSpectral * uEye * slit * inVoid;

  float a = inside * dissolve;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
  gl_FragColor.rgb += dither255(gl_FragCoord.xy);
}
`;
