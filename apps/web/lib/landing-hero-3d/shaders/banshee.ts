/**
 * The Banshee ("The Herald"), landing-hero-3d Requirements 5.6 and 5.7.
 * One quad; the fragment shader draws a 2D SDF in figure space where the
 * height is 1 and x = 0 is her centre line (the quad is shifted left by
 * uQuadCenterX so the train can trail down-left). Pieces, joined by smooth
 * unions: a hood with a pointed peak tilted slightly forward, narrow sloped
 * shoulders and arms (tapered capsules, no corners), a robe that narrows at the
 * waist and widens into a long train curving down-left, and three veil tatters
 * hanging from the arms that thin out and break up toward their ends. 3-octave
 * fbm warp grows toward the hem; the bottom 40 % dissolves into fog. Faceless:
 * the hood interior is a void with two thin eye slits. No hands, no face, no mouth.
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
uniform float uQuadCenterX;
uniform float uRimPx;
uniform float uEdgePx;
uniform float uRimStrength;
uniform float uWarpTop;
uniform float uWarpHem;
uniform float uHemFrac;
uniform float uEye;
uniform vec2 uWarpOffset;
// Signed hood-peak shift toward the Hero_Tombstone (figure units), from the lean.
uniform float uHoodShift;
varying vec2 vUv;
${COMMON_GLSL}
${NOISE_GLSL}

float sdEllipse(vec2 p, vec2 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-5);
}
// Capsule from a (radius ra) to b (radius rb), linearly tapered.
float sdTaper(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}
float smoothUnion(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// Robe: centre line curves down-left, half-width narrows to the waist then widens into the train.
float robe(vec2 p) {
  float top = 0.74;
  float t = clamp((top - p.y) / top, 0.0, 1.0);
  float cx = -0.24 * t * t;
  float w = mix(0.07, 0.06, smoothstep(0.0, 0.32, t)) + 0.13 * pow(smoothstep(0.28, 1.0, t), 1.4);
  float d = abs(p.x - cx) - w;
  return max(d * 0.9, p.y - top);
}

// Veil tatter hanging from (sx, sy): length len, sideways bend, thinning and fraying toward the end.
float tatter(vec2 p, float sx, float sy, float len, float bend, float w0, float seed) {
  float t = (sy - p.y) / len;
  float tc = clamp(t, 0.0, 1.0);
  float cx = sx + bend * tc * tc + 0.008 * sin(tc * 9.0 + seed * 6.0);
  float hw = mix(w0, 0.002, pow(tc, 0.8));
  float d = abs(p.x - cx) - hw;
  d = max(d, max(-t, t - 1.0) * len);
  // Fray: the end breaks into fragments (picked up by the motes in task 2).
  float fray = smoothstep(0.45, 1.0, tc) * (0.012 + 0.02 * vnoise(vec2(p.y * 60.0, seed * 13.0)));
  return d + fray;
}

float figure(vec2 p) {
  // Hood: slim shell plus a pointed peak tilted slightly forward (screen left).
  // The lean shifts the peak toward the Hero_Tombstone; the shell follows a little.
  float hood = sdEllipse(p - vec2(0.3 * uHoodShift, 0.83), vec2(0.085, 0.112));
  hood = smoothUnion(hood, sdTaper(p, vec2(0.4 * uHoodShift, 0.86), vec2(-0.028 + uHoodShift, 0.99), 0.07, 0.004), 0.03);
  // Narrow sloped shoulders and arms.
  float sh = min(
    sdTaper(p, vec2(0.0, 0.775), vec2(-0.092, 0.70), 0.05, 0.03),
    sdTaper(p, vec2(0.0, 0.775), vec2(0.092, 0.70), 0.05, 0.03));
  float arms = min(
    sdTaper(p, vec2(-0.092, 0.70), vec2(-0.118, 0.56), 0.03, 0.02),
    sdTaper(p, vec2(0.092, 0.70), vec2(0.116, 0.57), 0.03, 0.02));
  float d = smoothUnion(hood, sh, 0.035);
  d = smoothUnion(d, arms, 0.02);
  d = smoothUnion(d, robe(p), 0.05);
  // Veil tatters from the arms.
  float v = tatter(p, -0.122, 0.60, 0.46, -0.11, 0.02, 1.0);
  v = min(v, tatter(p, 0.118, 0.61, 0.50, -0.03, 0.018, 2.0));
  v = min(v, tatter(p, -0.10, 0.64, 0.34, -0.15, 0.014, 3.0));
  return smoothUnion(d, v, 0.012);
}

void main() {
  vec2 p0 = vec2((vUv.x - 0.5) * uQuadAspect + uQuadCenterX, vUv.y);

  // Warp grows toward the hem.
  float hem = 1.0 - smoothstep(0.0, uHemFrac, p0.y);
  float amp = mix(uWarpTop, uWarpHem, hem);
  vec2 w = vec2(fbm(p0 * 7.0 + uWarpOffset, 3), fbm(p0 * 7.0 + vec2(5.2, 1.3) - uWarpOffset, 3)) - 0.5;
  vec2 p = p0 + w * 2.0 * amp;

  float d = figure(p);
  float fw = max(fwidth(d), 1e-5);
  float inside = 1.0 - smoothstep(-uEdgePx * fw, uEdgePx * fw, d);

  // Bottom 40 % dissolves into the fog.
  float dissolve = smoothstep(0.0, uHemFrac, p0.y + (fbm(p0 * 10.0 + uWarpOffset, 3) - 0.5) * 0.16);
  // Fade before the quad edges, so nothing is ever clipped by the quad.
  float quadFade = smoothstep(0.0, 0.04, vUv.x) * (1.0 - smoothstep(0.96, 1.0, vUv.x))
                 * (1.0 - smoothstep(0.985, 1.0, vUv.y));

  // Fill with a faint cloth variation around the palette fill.
  vec3 col = uFill * (0.9 + 0.2 * fbm(p * 18.0, 3));

  // Thin moonlight rim on the moon-facing edges only; none on the far side, none in the hem.
  vec2 n = vec2(dFdx(d), dFdy(d));
  n = n / max(length(n), 1e-6);
  float rim = (1.0 - smoothstep(0.0, uRimPx * fw, -d)) * inside;
  float side = smoothstep(0.2, 0.75, dot(n, uMoonDir2D));
  // Backlit from behind her head: the rim fades out below the arms.
  float upper = smoothstep(0.5, 0.72, p0.y);
  col = mix(col, uMoonlight * uRimStrength, rim * side * upper);

  // Hood void (unwarped, so the slits stay crisp) and the two eye slits.
  float dVoid = sdEllipse(p0 - vec2(0.0, 0.815), vec2(0.065, 0.085));
  float inVoid = 1.0 - smoothstep(-0.006, 0.006, dVoid);
  col = mix(col, uFill * 0.2, inVoid);
  vec2 q = vec2(abs(p0.x) - 0.026, p0.y - 0.808);
  float slit = 1.0 - smoothstep(0.0, 0.004, sdEllipse(q, vec2(0.018, 0.0038)));
  col += uSpectral * uEye * slit * inVoid;

  float a = inside * dissolve * quadFade;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
  gl_FragColor.rgb += dither255(gl_FragCoord.xy);
}
`;
