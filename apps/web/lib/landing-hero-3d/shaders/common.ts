/**
 * Shared GLSL for the landing hero (landing-hero-3d): an integer hash and the
 * 1/255 dither every gradient shader ends with (Requirement 5.12).
 * Written for this project (WebGL2 / GLSL ES 3.00 integer ops).
 */

/** Formats a number as a GLSL float literal. */
export function glslFloat(n: number): string {
  if (!Number.isFinite(n)) throw new Error(`glslFloat: not finite: ${n}`);
  const s = String(n);
  return /[.e]/.test(s) ? s : `${s}.0`;
}

export const COMMON_GLSL = /* glsl */ `
uint lhMix(uint x) {
  x ^= x >> 16u;
  x *= 0x7feb352du;
  x ^= x >> 15u;
  x *= 0x846ca68bu;
  x ^= x >> 16u;
  return x;
}
// Hash of the integer cell containing p, in [0, 1].
float hash12(vec2 p) {
  ivec2 i = ivec2(floor(p));
  uint h = lhMix(uint(i.x) * 1664525u + lhMix(uint(i.y) + 1013904223u));
  return float(h) * (1.0 / 4294967295.0);
}
// Zero-mean dither of one 8-bit step, from the fragment's pixel.
float dither255(vec2 fragCoord) {
  return (hash12(fragCoord) - 0.5) / 255.0;
}
`;
