/**
 * Loop timeline for the /landing hero (landing-hero-3d, Requirements 5.1, 5.8,
 * 6.1–6.5). Three-free: every animated value is a pure function of the
 * Loop_Phase u, so a frozen `heroT` and the live clock render the same frame.
 *
 * Seamless loop:
 * - Periodic values use whole cycles per loop (bob 7, sway ART.sway.cyclesX/Y),
 *   so they match at u = 0 and u → 1.
 * - `driftAngle = 2πu` is an angle: it jumps from ~2π back to 0 at the seam,
 *   which is the same direction. Consumers only use cos/sin of it, so seam
 *   checks must compare `cos(driftAngle)` and `sin(driftAngle)`, not the raw
 *   number.
 * - Every Signature_Moment channel is exactly idle outside [0.55, 0.95].
 *
 * Schedule (design.md, Timeline): smoothstep ramps, except `rise`, which goes
 * up with easeOutBack.
 *   flare      0.55–0.58 up, 0.6725–0.70 down
 *   turn, eye  0.58–0.60 up, 0.70–0.75 down
 *   ring       0.60–0.6725 radius 0 → max, strength fades in then out
 *   resurrect  0.6725–0.70 up, held full 0.70–0.85, 0.85–0.95 down
 *   rise       0.6725–0.70 up (easeOutBack to ART.riseUnits), held 0.70–0.85, 0.85–0.95 down
 */
import { ART } from "./art";

/** Length of one seamless loop, seconds. */
export const LOOP_SECONDS = 40;

/** Loop_Phase u in [0, 1) for a clock time t in seconds (any sign). */
export function loopPhase(tSeconds: number): number {
  const m = ((tSeconds % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS;
  const u = m / LOOP_SECONDS;
  return u >= 1 ? 0 : u;
}

export interface HeroFrame {
  u: number;
  /** Banshee hover bob, metres (±ART.bobAmplitude). */
  bob: number;
  /** Camera sway, metres. */
  sway: { x: number; y: number };
  /** 2πu, for cloud and fog noise offsets on a circle. Compare via cos/sin. */
  driftAngle: number;
  /** 0..1 ember flare on the Hero_Tombstone. */
  flare: number;
  /** 0..1 lean toward the Hero_Tombstone, × ART.bansheeLeanDeg (roll) and ART.bansheeHoodShift. */
  turn: number;
  /** ART.eyeIdle .. ART.eyePeak. */
  eye: number;
  /** 0..ART.ringMaxRadius. */
  ringRadius: number;
  /** 0..1 ring envelope. */
  ringStrength: number;
  /** 0..1 ember → spectral mix on the Hero_Tombstone. */
  resurrect: number;
  /** 0..ART.riseUnits (+ easeOutBack overshoot). */
  rise: number;
}

/** Signature_Moment schedule (u). */
export const SCHEDULE = {
  flareUp: [0.55, 0.58],
  turnUp: [0.58, 0.6],
  ring: [0.6, 0.6725],
  flareDown: [0.6725, 0.7],
  resurrectUp: [0.6725, 0.7],
  turnDown: [0.7, 0.75],
  /** Resurrected and risen state held from resurrectUp's end to settle's start. */
  settle: [0.85, 0.95],
} as const;

const TAU = Math.PI * 2;

/** Hermite smoothstep: 0 at u ≤ a, 1 at u ≥ b. */
function smoothstep(a: number, b: number, u: number): number {
  const x = Math.min(1, Math.max(0, (u - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

/** easeOutBack on [0, 1]: 0 at 0, exactly 1 at 1, overshoots in between. */
function easeOutBack(x: number): number {
  const c1 = ART.riseOvershoot;
  const c3 = c1 + 1;
  const y = x - 1;
  return 1 + c3 * y * y * y + c1 * y * y;
}

/** 0 before `up`, 1 between, back to 0 after `down` (smoothstep both ways). */
function pulse(up: readonly [number, number], down: readonly [number, number], u: number): number {
  return smoothstep(up[0], up[1], u) * (1 - smoothstep(down[0], down[1], u));
}

/**
 * Every animated value for Loop_Phase u (any real; wrapped into [0, 1)).
 * Pass `out` to reuse a frame object and avoid per-frame allocation.
 */
export function heroTimeline(u: number, out?: HeroFrame): HeroFrame {
  const w = u - Math.floor(u);
  const p = w >= 1 ? 0 : w;

  const flare = pulse(SCHEDULE.flareUp, SCHEDULE.flareDown, p);
  const turn = pulse(SCHEDULE.turnUp, SCHEDULE.turnDown, p);
  const eye = ART.eyeIdle + (ART.eyePeak - ART.eyeIdle) * turn;

  // Wail ring: radius eases out to its max; strength fades in fast, out slow.
  const [r0, r1] = SCHEDULE.ring;
  const inRing = p > r0 && p < r1;
  const rp = inRing ? (p - r0) / (r1 - r0) : 0;
  const ringRadius = inRing ? ART.ringMaxRadius * (1 - (1 - rp) * (1 - rp)) : 0;
  const ringStrength = inRing ? smoothstep(0, 0.15, rp) * (1 - smoothstep(0.55, 1, rp)) : 0;

  const resurrect = pulse(SCHEDULE.resurrectUp, SCHEDULE.settle, p);

  const [a0, a1] = SCHEDULE.resurrectUp;
  const riseUp = p <= a0 ? 0 : p >= a1 ? 1 : easeOutBack((p - a0) / (a1 - a0));
  const rise = ART.riseUnits * riseUp * (1 - smoothstep(SCHEDULE.settle[0], SCHEDULE.settle[1], p));

  const frame = out ?? ({ sway: { x: 0, y: 0 } } as HeroFrame);
  frame.u = p;
  frame.bob = ART.bobAmplitude * Math.sin(TAU * ART.bobCyclesPerLoop * p);
  frame.sway.x = ART.sway.x * Math.sin(TAU * ART.sway.cyclesX * p);
  frame.sway.y = ART.sway.y * Math.sin(TAU * ART.sway.cyclesY * p);
  frame.driftAngle = TAU * p;
  frame.flare = flare;
  frame.turn = turn;
  frame.eye = eye;
  frame.ringRadius = ringRadius;
  frame.ringStrength = ringStrength;
  frame.resurrect = resurrect;
  frame.rise = rise;
  return frame;
}

/** The frame at rest: heroTimeline(0). Nothing flares, eyes at idle. */
export const IDLE_FRAME: Readonly<HeroFrame> = (() => {
  const f = heroTimeline(0);
  Object.freeze(f.sway);
  return Object.freeze(f);
})();
