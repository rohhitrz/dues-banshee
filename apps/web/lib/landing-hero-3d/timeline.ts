/**
 * Loop timeline for the /landing hero (landing-hero-3d, Requirements 5.1, 6.5).
 * Three-free: every animated value is a pure function of the Loop_Phase u.
 *
 * STUB (task 1.4): only `IDLE_FRAME` exists, so the static composition at
 * checkpoint 1 has no motion. Task 2.1 adds `heroTimeline(u)` with the full
 * schedule from design.md.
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
  /** Treadmill phase (u): grave z offset = treadmill · L, wrapped by z mod L. */
  treadmill: number;
  /** 2πu, for cloud and fog noise offsets on a circle. */
  driftAngle: number;
  /** 0..1 ember flare on the Hero_Tombstone. */
  flare: number;
  /** 0..1, × ART.bansheeTurnDeg. */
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

/** The frame at rest (u = 0): nothing flares, eyes at idle. */
export const IDLE_FRAME: Readonly<HeroFrame> = Object.freeze({
  u: 0,
  bob: 0,
  sway: Object.freeze({ x: 0, y: 0 }),
  treadmill: 0,
  driftAngle: 0,
  flare: 0,
  turn: 0,
  eye: ART.eyeIdle,
  ringRadius: 0,
  ringStrength: 0,
  resurrect: 0,
  rise: 0,
});
