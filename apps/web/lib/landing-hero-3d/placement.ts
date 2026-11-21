/**
 * Deterministic graveyard placement (landing-hero-3d, Requirement 5.10).
 * Three-free: a pure function of the seed (mulberry32 + rejection sampling).
 *
 * Screen maths here uses the camera at ART.camera looking down -z with the
 * fixed vertical FOV; the small pitch is ignored (it does not change screen x
 * by more than about 1 %, well inside ART.bansheeBandMargin).
 */
import { ART } from "./art";

export interface Grave {
  x: number;
  z: number;
  height: number;
  tiltRad: number;
  yawRad: number;
}

export interface Layout {
  /** 20–30, treadmill field. */
  graves: Grave[];
  trees: { x: number; z: number; height: number }[];
  fence: { x0: number; x1: number; z: number }[];
  heroTombstone: { x: number; z: number };
  gate: { x: number; z: number };
  /** Strip from camera to gate. */
  path: { xMin: number; xMax: number };
}

/** Treadmill samples per wrap for the band check. */
export const TREADMILL_SAMPLES = 32;
/** Wrap length L of the treadmill field (m). */
export const WRAP_LENGTH = ART.field.zNear - ART.field.zFar;
/** The Banshee's screen band (screen x fractions), margin included. */
export const BANSHEE_BAND = {
  min: ART.bansheeScreenX - ART.bansheeBandHalfWidth - ART.bansheeBandMargin,
  max: ART.bansheeScreenX + ART.bansheeBandHalfWidth + ART.bansheeBandMargin,
} as const;

const TAN_HALF_FOV = Math.tan((ART.vFovDeg * Math.PI) / 360);

/** Aspects checked by the band test: linear over [minAspect, maxAspect], plus 16/9. */
export const CHECK_ASPECTS: readonly number[] = (() => {
  const out: number[] = [];
  const n = Math.max(2, ART.aspectSamples);
  for (let i = 0; i < n; i += 1) {
    out.push(ART.minAspect + ((ART.maxAspect - ART.minAspect) * i) / (n - 1));
  }
  out.push(16 / 9);
  return out;
})();

/** Seeded PRNG in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** z of a treadmill object with start z0 at treadmill phase s in [0, 1): wraps by z mod L. */
export function treadmillZ(z0: number, phase: number): number {
  const m = (((z0 - ART.field.zFar + phase * WRAP_LENGTH) % WRAP_LENGTH) + WRAP_LENGTH) % WRAP_LENGTH;
  return ART.field.zFar + m;
}

/** Screen x fraction (0 left, 1 right) of world point (x, z) for an aspect. */
export function screenX(x: number, z: number, aspect: number): number {
  const depth = ART.camera.z - z;
  return 0.5 + (0.5 * (x - ART.camera.x)) / (depth * TAN_HALF_FOV * aspect);
}

/** True when [x - halfWidth, x + halfWidth] at depth z overlaps the Banshee band. */
export function inBansheeBand(x: number, halfWidth: number, z: number, aspect: number): boolean {
  const left = screenX(x - halfWidth, z, aspect);
  const right = screenX(x + halfWidth, z, aspect);
  return right >= BANSHEE_BAND.min && left <= BANSHEE_BAND.max;
}

/** True when [x - halfWidth, x + halfWidth] overlaps the path strip. */
export function inPath(x: number, halfWidth: number): boolean {
  return x + halfWidth >= ART.path.xMin && x - halfWidth <= ART.path.xMax;
}

/** True when a static object at (x, z) overlaps the band for any checked aspect. */
export function hitsBandStatic(x: number, halfWidth: number, z: number): boolean {
  return CHECK_ASPECTS.some((a) => inBansheeBand(x, halfWidth, z, a));
}

/** True when a treadmill track starting at z0 overlaps the band at any sample and aspect. */
export function trackHitsBand(x: number, halfWidth: number, z0: number): boolean {
  for (let k = 0; k < TREADMILL_SAMPLES; k += 1) {
    const z = treadmillZ(z0, k / TREADMILL_SAMPLES);
    if (hitsBandStatic(x, halfWidth, z)) return true;
  }
  return false;
}

/** World position of the Banshee's feet for a viewport aspect (screen x = ART.bansheeScreenX). */
export function bansheeAnchor(aspect: number): { x: number; y: number; z: number } {
  const z = ART.camera.z - ART.bansheeDepth;
  const x = ART.camera.x + (ART.bansheeScreenX * 2 - 1) * TAN_HALF_FOV * ART.bansheeDepth * aspect;
  return { x, y: ART.bansheeRiseY, z };
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** xz distance with z measured around the treadmill wrap. */
function wrappedDistance(ax: number, az: number, bx: number, bz: number): number {
  const dz = Math.abs(az - bz) % WRAP_LENGTH;
  const dzw = Math.min(dz, WRAP_LENGTH - dz);
  return Math.hypot(ax - bx, dzw);
}

/** Seeded layout: same seed → same layout. */
export function layoutGraveyard(seed: number): Layout {
  const rng = mulberry32(seed);

  // Hero tombstone first: graves keep their tracks clear of it.
  const zone = ART.heroTombstoneZone;
  const hw = ART.heroTombstoneHalfWidth;
  let heroTombstone: { x: number; z: number } = { x: zone.xMin, z: zone.zMin };
  for (let i = 0; i < 200; i += 1) {
    const x = lerp(zone.xMin, zone.xMax, rng());
    const z = lerp(zone.zMin, zone.zMax, rng());
    if (!inPath(x, hw) && !hitsBandStatic(x, hw, z)) {
      heroTombstone = { x, z };
      break;
    }
  }

  // Treadmill graves.
  const { field } = ART;
  const target =
    ART.graveCount.min + Math.floor(rng() * (ART.graveCount.max - ART.graveCount.min + 1));
  const maxTilt = (ART.graveMaxTiltDeg * Math.PI) / 180;
  const graves: Grave[] = [];
  for (let tries = 0; tries < ART.placementMaxTries && graves.length < target; tries += 1) {
    const x = lerp(field.xMin, field.xMax, rng());
    const z = lerp(field.zFar, field.zNear, rng());
    const height = lerp(ART.graveHeight.min, ART.graveHeight.max, rng());
    const tiltRad = (rng() * 2 - 1) * maxTilt;
    const yawRad = (rng() * 2 - 1) * 0.35;
    const g = ART.graveHalfWidth;
    if (inPath(x, g)) continue;
    // The hero tombstone is static, so a track through its x would pass through it.
    if (Math.abs(x - heroTombstone.x) < g + hw + 0.1) continue;
    if (trackHitsBand(x, g, z)) continue;
    if (graves.some((o) => wrappedDistance(o.x, o.z, x, z) < ART.graveMinSpacing)) continue;
    graves.push({ x, z, height, tiltRad, yawRad });
  }

  // Bare trees, alternating zones; a tree in front of the Banshee must stay out of her band.
  const treeTarget =
    ART.treeCount.min + Math.floor(rng() * (ART.treeCount.max - ART.treeCount.min + 1));
  const bansheeZ = ART.camera.z - ART.bansheeDepth;
  const trees: Layout["trees"] = [];
  for (let i = 0; i < treeTarget; i += 1) {
    let placed = false;
    for (let pass = 0; pass < ART.treeZones.length && !placed; pass += 1) {
      const tz = ART.treeZones[(i + pass) % ART.treeZones.length];
      if (!tz) continue;
      for (let tries = 0; tries < 60 && !placed; tries += 1) {
        const x = lerp(tz.xMin, tz.xMax, rng());
        const z = lerp(tz.zMin, tz.zMax, rng());
        const height = lerp(ART.treeHeight.min, ART.treeHeight.max, rng());
        if (z > bansheeZ - 1 && hitsBandStatic(x, ART.treeHalfWidth, z)) continue;
        if (trees.some((o) => Math.hypot(o.x - x, o.z - z) < ART.treeMinSpacing)) continue;
        trees.push({ x, z, height });
        placed = true;
      }
    }
  }

  return {
    graves,
    trees,
    fence: [
      { x0: ART.fence.leftX[0], x1: ART.fence.leftX[1], z: ART.fence.z },
      { x0: ART.fence.rightX[0], x1: ART.fence.rightX[1], z: ART.fence.z },
    ],
    heroTombstone,
    gate: { x: ART.gate.x, z: ART.gate.z },
    path: { xMin: ART.path.xMin, xMax: ART.path.xMax },
  };
}
