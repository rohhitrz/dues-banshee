/**
 * Art direction for the /landing hero (landing-hero-3d, Requirement 4).
 * The only place for colours and tuning numbers in the 3D code, and the only
 * file there allowed to hold hex colour literals. Starting values; they are
 * tuned at checkpoint 1. Tests pin the ranges from the requirements, not these
 * exact numbers.
 *
 * World units: metres. Right-handed, y up. The camera sits near the origin and
 * looks down -z, so "depth" is -z and screen x grows with world x.
 * Screen coordinates are fractions of the viewport: x 0 = left, 1 = right;
 * y 0 = bottom, 1 = top.
 */

export const PALETTE = {
  night: "#0C0A14",
  nightDeep: "#07080B",
  bone: "#ECE7DB",
  spectral: "#7CE8C0",
  ember: "#FF8A3D",
  moonlight: "#F3EBD3",
} as const;

export type PaletteName = keyof typeof PALETTE;

export const ART = {
  /** Placement seed (mulberry32). */
  seed: 1031,

  // ── Camera ──────────────────────────────────────────────────────────────
  /** Vertical field of view, degrees. */
  vFovDeg: 35,
  /** Camera position (m). Looks down -z, slightly tilted down. */
  camera: { x: 0, y: 1.6, z: 0, pitchDeg: -3 },
  /** Camera sway amplitude (m) and whole cycles per 40 s loop. */
  sway: { x: 0.05, y: 0.025, cyclesX: 1, cyclesY: 2 },
  /** Aspect ratios the layout must work for (width / height). */
  minAspect: 1.2,
  maxAspect: 2.6,

  // ── Fog ─────────────────────────────────────────────────────────────────
  /** exp2 fog density (per m). */
  fogDensity: 0.045,
  /** Height factor falloff (per m above the ground): thicker near the ground. */
  fogHeightFalloff: 0.35,
  /** Max alpha of each fbm fog plane (Requirement 4.1: 0.12). */
  fogLayerMaxAlpha: 0.12,
  /** Depths (m, distance from the camera) of the 3 far and 2 near fog planes. */
  fogFarDepths: [26, 20, 14],
  fogNearDepths: [7, 4],
  /** Fog planes fade out when closer than this to the camera (m). */
  fogNearFade: 2.5,
  /** Radius (noise units) of the circular noise drift per loop. */
  noiseDriftRadius: 1.5,

  // ── Sky and moon ────────────────────────────────────────────────────────
  /** Moon centre on screen: upper right. */
  moonScreen: { x: 0.8, y: 0.74 },
  /** Moon disc and halo angular radius (degrees). */
  moonRadiusDeg: 4.2,
  moonHaloRadiusDeg: 14,
  /** Cloud fbm octaves (Requirement 5.3: at most 4). */
  cloudOctaves: 4,
  /** Moon-ray quads (3–4), all kept at screen x ≥ 0.5. */
  moonRayCount: 4,
  moonRayMaxAlpha: 0.06,
  /** Bright elements (moon, rays, rim, eyes, motes, hero tombstone, candle) stay at or right of this screen x. */
  brightMinScreenX: 0.5,

  // ── Banshee ("The Herald") ──────────────────────────────────────────────
  /** Screen x of the Banshee's centre line: right third. */
  bansheeScreenX: 0.8,
  /** Banshee height as a fraction of the viewport height (35–45 %). */
  bansheeHeightFrac: 0.4,
  /** Distance from the camera (m) at which the Banshee stands, on the rise behind the gate. */
  bansheeDepth: 22,
  /** Height of the rise she stands on (m above the ground). */
  bansheeRiseY: 1.0,
  /** Half-width of her screen band, plus a margin, for placement rejection (screen fractions). */
  bansheeBandHalfWidth: 0.1,
  bansheeBandMargin: 0.04,
  /** Moonlight rim width (SDF units, quad UV space). */
  rimWidth: 0.025,
  /** fbm warp amplitude at the top and at the hem; the hem band is the bottom 30 %. */
  warpTop: 0.01,
  warpHem: 0.09,
  hemDissolveFrac: 0.3,
  /** Eye intensity (Requirement 4.1). */
  eyeIdle: 0.4,
  eyePeak: 2.0,
  /** Hover bob: ±0.03 m, 7 whole cycles per 40 s loop (≈ 5.71 s period, no seam). */
  bobAmplitude: 0.03,
  bobCyclesPerLoop: 7,
  /** Turn toward the hero tombstone during the signature moment (degrees). */
  bansheeTurnDeg: 20,

  // ── Signature moment ────────────────────────────────────────────────────
  /** Wail ring max radius and Gaussian width (m, world xz from the Banshee anchor). */
  ringMaxRadius: 14,
  ringWidth: 1.2,
  /** Max mix toward spectral in the fog, so fills never turn saturated green. */
  ringTintMax: 0.35,
  /** Hero tombstone rise (m), easeOutBack. */
  riseUnits: 0.5,
  /** easeOutBack overshoot constant. */
  riseOvershoot: 1.70158,
  /** Candle glow bow distance at full ring strength (m). */
  candleBow: 0.25,

  // ── Graveyard layout (world xz, metres) ─────────────────────────────────
  /** Tombstone count range (Requirement 5.5: 20–30). */
  graveCount: { min: 20, max: 30 },
  /** Tombstone size and tilt ranges. */
  graveHeight: { min: 0.5, max: 1.1 },
  graveMaxTiltDeg: 9,
  /**
   * Treadmill field for the graves. z runs from zFar to zNear (both negative);
   * the wrap length L = zNear - zFar, and the wrap happens at zFar, inside the far fog.
   */
  field: { xMin: -14, xMax: 14, zNear: -4, zFar: -30 },
  /** Max sampling tries before placement stops. */
  placementMaxTries: 4000,
  /**
   * Path strip from the camera toward the gate: no grave has x in [xMin, xMax].
   * Centred on the gate, right of the camera axis, so the gate lands right of centre.
   */
  path: { xMin: 2.2, xMax: 3.8 },
  /** Cemetery gate (m): on the path, in front of the Banshee's rise. */
  gate: { x: 3, z: -16, width: 2.2, height: 2.6 },
  /** Fence runs along the gate line on both sides of the gate. */
  fence: { z: -16, height: 1.1, leftX: [-12, 1.9], rightX: [4.1, 14] },
  /** Bare trees: off the treadmill, in two side zones behind the fence. */
  treeCount: { min: 3, max: 5 },
  treeZones: [
    { xMin: -13, xMax: -6, zMin: -26, zMax: -17 },
    { xMin: 7, xMax: 13, zMin: -27, zMax: -18 },
  ],
  treeHeight: { min: 3.5, max: 6 },
  /**
   * Hero tombstone zone: left of the path, right of the camera axis, so it sits
   * at screen x ≥ 0.5 for every aspect and stays left of the Banshee band
   * (checked: x 1.0 at z -10, aspect 1.2 → screen x ≈ 0.63 < band edge 0.66).
   * Because grave tracks sweep the whole treadmill depth, the band rejection
   * leaves the treadmill graves in the left half (x ≲ 0.5), which is also where
   * the dark-only rule for the text column wants them.
   */
  heroTombstoneZone: { xMin: 0.4, xMax: 1.0, zMin: -12, zMax: -10 },
  heroTombstoneHeight: 1.0,
  /** Candle glow sprite offset from the gate post (m). */
  candle: { dx: 0.9, y: 0.9, size: 0.8 },

  // ── Motes ───────────────────────────────────────────────────────────────
  /** Hem motes (Requirement 5.9: 1,500–2,500), 1–3 px. */
  moteCount: 2000,
  /** Ember and spectral motes for the signature moment. */
  eventMoteCount: 160,
  moteSizePx: { min: 1, max: 3 },
  /** Whole-number mote cycles per loop (phase = fract(seed + k·u)). */
  moteCyclesPerLoop: 3,

  // ── Placement tuning ────────────────────────────────────────────────────
  /** Half-width (m) used for a grave's path and band checks (widest grave, tilt included). */
  graveHalfWidth: 0.36,
  /** Min xz distance between graves (m); z distance measured around the treadmill wrap. */
  graveMinSpacing: 1.4,
  /** Half-width (m) of the hero tombstone for its path and band checks. */
  heroTombstoneHalfWidth: 0.4,
  /** Crown half-width (m) of a bare tree for its band check, and min tree spacing (m). */
  treeHalfWidth: 1.6,
  treeMinSpacing: 3,
  /** Aspect samples (linear over [minAspect, maxAspect], plus 16/9) for the band check. */
  aspectSamples: 9,
  // ── Scene tuning ────────────────────────────────────────────────────────
  /** Sky sphere radius and ground plane size (m); camera far plane. */
  skyRadius: 150,
  groundSize: 240,
  cameraFar: 200,
  /** Mix toward moonlight (linear) for the fog colour, the sky horizon and the ground highlights. */
  fogMoonMix: 0.022,
  groundMoonMix: 0.012,
  /** Grave stone: mix of nightDeep toward bone; top/side face brightening via vertex colours. */
  graveBoneMix: 0.05,
  graveTopLift: 1.7,
  graveSideLift: 1.3,
  /** Halo strength around the moon and cloud coverage threshold (0..1 fbm). */
  moonHaloStrength: 0.22,
  cloudCover: 0.5,
  /** Fog plane look: mix toward moonlight of the plane tint, noise scale, vertical falloff (per m). */
  fogPlaneMoonMix: 0.08,
  fogPlaneNoiseScale: 0.22,
  fogPlaneFalloff: 0.8,
  /** Fog plane height range (m, world y); the profile fades in from the ground so no ground seam shows. */
  fogPlaneYMin: -0.5,
  fogPlaneYMax: 5,
  /** Height fog: factor at great height (the near-ground factor is 1). */
  fogHeightMin: 0.55,
  /** Banshee quad width / height, rim strength, eye-slit and eye-glow sizes (m). */
  bansheeQuadAspect: 0.6,
  bansheeRimStrength: 0.85,
  eyeGlowSize: { w: 0.9, h: 0.45 },
  eyeGlowStrength: 0.22,
  /** Rise under the Banshee: radius and height (m). */
  rise: { radius: 6, height: 1.0 },
  /** Candle glow strength. */
  candleStrength: 0.9,
  /** Moon-ray screen layout: base x (screen fractions), base y and base half-widths. */
  moonRayBaseX: [0.6, 0.7, 0.88, 0.98],
  moonRayBaseY: 0.08,
  moonRayBaseHalfWidth: [0.04, 0.06, 0.05, 0.07],
  moonRayApexHalfWidth: 0.012,
  // ── Renderer ────────────────────────────────────────────────────────────
  /** Device pixel ratio cap, and the fallback when frames are slow. */
  maxPixelRatio: 1.5,
  slowPixelRatio: 1.0,
  /** Average frame time (ms over 60 frames) that triggers the fallback. */
  slowFrameMs: 20,
  /** Per-frame delta clamp (s). */
  maxFrameDelta: 0.1,
} as const;

export type Art = typeof ART;
