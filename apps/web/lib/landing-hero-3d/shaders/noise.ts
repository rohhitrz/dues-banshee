/**
 * Value noise and fbm for the landing hero (landing-hero-3d). Written fresh for
 * this project; needs COMMON_GLSL (hash12) before it.
 */
export const NOISE_GLSL = /* glsl */ `
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 w = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
}
// fbm with 1..4 octaves, normalised to [0, 1].
float fbm(vec2 p, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float norm = 0.0;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    if (i >= octaves) break;
    sum += amp * vnoise(p);
    norm += amp;
    p = rot * p * 2.03 + vec2(17.1, 9.7);
    amp *= 0.5;
  }
  return sum / norm;
}
`;
