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
  moonScreen: { x: 0.8, y: 0.85 },
  /** Moon disc and halo angular radius (degrees). Checkpoint 1: disc at 70 %, halo larger and softer. */
  moonRadiusDeg: 2.95,
  moonHaloRadiusDeg: 22,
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
  bansheeHeightFrac: 0.43,
  /** Distance from the camera (m) at which the Banshee stands, on the rise behind the gate. */
  bansheeDepth: 22,
  /** Height of the rise she stands on (m above the ground). */
  bansheeRiseY: 1.0,
  /** Half-width of her screen band, plus a margin, for placement rejection (screen fractions). */
  bansheeBandHalfWidth: 0.1,
  bansheeBandMargin: 0.04,
  /** Moonlight rim width in device pixels (≈ 1–2 CSS px at 1440 px width), moon-facing edges only. */
  rimWidthPx: 2,
  /** Soft silhouette edge, device pixels (total ramp ≈ 2 × this). */
  edgeSoftPx: 1.25,
  /** fbm warp amplitude at the top and at the hem; the hem band is the bottom 40 %. */
  warpTop: 0.006,
  warpHem: 0.07,
  hemDissolveFrac: 0.4,
  /** Eye intensity (Requirement 4.1). */
  eyeIdle: 0.4,
  eyePeak: 2.0,
  /** Hover bob: ±0.03 m, 7 whole cycles per 40 s loop (≈ 5.71 s period, no seam). */
  bobAmplitude: 0.03,
  bobCyclesPerLoop: 7,
  /**
   * Lean toward the hero tombstone during the signature moment (checkpoint 2,
   * replaces the yaw turn): roll of the quad about the view axis (degrees, at
   * turn = 1, pivot at her base) and the hood-peak shift toward the tombstone
   * (figure units, height 1).
   */
  bansheeLeanDeg: 6,
  bansheeHoodShift: 0.035,

  // ── Signature moment ────────────────────────────────────────────────────
  /** Wail ring max radius and Gaussian width (m, world xz from the Banshee anchor). */
  ringMaxRadius: 14,
  ringWidth: 1.6,
  /**
   * Max effective tint toward spectral of the ring (fog glow and ground), so
   * fills never turn saturated green. The fog planes add it as light inside
   * the band while their alpha stays ≤ fogLayerMaxAlpha.
   */
  ringTintMax: 0.35,
  /** Hero tombstone rise (m), easeOutBack. */
  riseUnits: 0.7,
  /** easeOutBack overshoot constant. */
  riseOvershoot: 1.70158,
  /** Candle glow bow distance at full ring strength (m). */
  candleBow: 0.25,
  /** Candle glow scale and intensity gain at full ring strength (fraction). */
  candleRingScale: 0.3,
  candleRingIntensity: 0.4,
  /** Fog planes: noise-domain offset (noise units) and density boost at full ring strength. */
  ringFogNoiseOffset: 0.8,
  ringFogDensityBoost: 0.35,
  /** Share of ringTintMax each fog plane adds as glow (bands from several planes can overlap). */
  ringFogGlowShare: 0.3,
  /** Share of ringTintMax mixed into the ground under the ring. */
  ringGroundShare: 0.6,
  /** Hero tombstone emissive strength: ember at full flare, spectral at full resurrection (restrained). */
  heroFlareStrength: 1.1,
  heroSpectralStrength: 1.4,
  /** Share of the height fog removed from the hero tombstone at full resurrection. */
  heroResurrectFogCut: 0.85,
  /** Green glow sprite behind the resurrected tombstone: size (m), intensity at full resurrection, offset behind it (m). */
  heroGlowSize: 2.3,
  heroGlowStrength: 0.4,
  /** Gaussian falloff of the candle, eye and resurrection glow sprites. */
  candleGlowFalloff: 12,
  eyeGlowFalloff: 16,
  heroGlowFalloff: 20,
  heroGlowBehind: 0.25,
  /** Eye glow at peak: sprite scale and extra intensity gain (× at eye = eyePeak). */
  eyeGlowPeakScale: 2.5,
  eyeGlowPeakGain: 2.2,

  // ── Graveyard layout (world xz, metres) ─────────────────────────────────
  /** Tombstone count range (Requirement 5.5: 20–30). */
  graveCount: { min: 20, max: 30 },
  /** Tombstone size and tilt ranges. */
  graveHeight: { min: 0.5, max: 1.1 },
  graveMaxTiltDeg: 9,
  /** Static field for the graves. z runs from zFar to zNear (both negative). */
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
  /** Bare trees: in two side zones behind the fence. */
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
   */
  heroTombstoneZone: { xMin: 0.4, xMax: 1.0, zMin: -12, zMax: -10 },
  heroTombstoneHeight: 1.0,
  /** Candle flame glow on top of the gate's right post: height above the post cap (m), sprite size (m), x/y stretch. */
  candle: { aboveCap: 0.1, size: 0.32, stretch: { x: 1.15, y: 0.85 } },

  // ── Motes ───────────────────────────────────────────────────────────────
  /** Hem motes (Requirement 5.9: 1,500–2,500), 1–3 px. Checkpoint 2: fewer, softer. */
  moteCount: 1500,
  /** Ember and spectral motes for the signature moment. */
  eventMoteCount: 160,
  moteSizePx: { min: 1, max: 3 },
  /** Hem motes draw at the larger end of the range so the soft falloff reads round, not as glitter. */
  hemMoteSizePx: { min: 1.6, max: 3 },
  /** Hem motes spawn in this band of the figure height (inside the dissolving hem, above the gate). */
  hemMoteSpawnY: { min: 0.26, max: 0.4 },
  /** Whole-number mote cycles per loop (phase = fract(seed + k·u)). */
  moteCyclesPerLoop: 3,
  /** Per-point extra whole cycles: k = cycles + floor(rand · jitter), so speeds vary. */
  moteCycleJitter: 3,
  /** Hem motes: max alpha (faint), rise over one life (figure heights), outward drift, depth spread (m). */
  moteAlpha: 0.16,
  moteRise: { min: 0.04, max: 0.12 },
  moteSpread: 0.08,
  moteDepthSpread: 0.3,
  /** Hem mote tint: share of spectral mixed into moonlight at most. */
  moteSpectralMax: 0.6,
  /** Event motes: whole cycles per loop (≈ 3.3 s life), alpha, rise over one life (m), half-width (m). */
  eventMoteCyclesPerLoop: 12,
  eventMoteCycleJitter: 2,
  eventMoteAlpha: 0.8,
  eventMoteRise: { min: 0.8, max: 1.6 },
  eventMoteSpread: 0.32,
  /** Motes fade out over this screen-x width left of brightMinScreenX + width. */
  moteScreenFade: 0.03,

  // ── Placement tuning ────────────────────────────────────────────────────
  /** Half-width (m) used for a grave's path and band checks (widest grave, tilt included). */
  graveHalfWidth: 0.36,
  /** Min xz distance between graves, and between a grave and the hero tombstone (m). */
  graveMinSpacing: 1.4,
  /** Half-width (m) of the hero tombstone for its path and band checks. */
  heroTombstoneHalfWidth: 0.4,
  /** Crown half-width (m) of a bare tree for its band check, and min tree spacing (m). */
  treeHalfWidth: 2.2,
  treeMinSpacing: 3,
  /** Aspect samples (linear over [minAspect, maxAspect], plus 16/9) for the band check. */
  aspectSamples: 9,
  // ── Scene tuning ────────────────────────────────────────────────────────
  /** Sky sphere radius and ground plane size (m); camera far plane. */
  skyRadius: 150,
  groundSize: 240,
  cameraFar: 200,
  /** Mix toward moonlight (linear) for the fog colour, the sky horizon and the ground highlights. Low, so fog stays night-violet. */
  fogMoonMix: 0.002,
  groundMoonMix: 0.003,
  /**
   * Night-violet push (checkpoint 1: sky and fog read charcoal). The zenith
   * mixes nightDeep toward night; the horizon and fog use night scaled by a
   * gain (linear), so the hue stays the Palette's #0C0A14 violet.
   */
  skyZenithNightMix: 0.75,
  skyHorizonGain: 1.6,
  fogNightGain: 1.35,
  /** Mix toward moonlight of the moon-lit cloud colour. */
  cloudMoonMix: 0.05,
  /**
   * Stone shading (graves and hero tombstone): mix of night toward bone, the
   * vertical gradient (base → top multiplier), ground-contact darkening height
   * (m of the unit stone) and strength, moon-side top-edge highlight, grain.
   */
  graveBoneMix: 0.022,
  heroStoneBoneMix: 0.035,
  stoneBaseShade: 0.3,
  stoneTopShade: 1.3,
  stoneContactHeight: 0.14,
  stoneContactDark: 0.7,
  stoneEdgeHighlight: 3.0,
  stoneGrain: 0.2,
  /** Stones left of this screen x get no highlight and are dimmed to stoneLeftDim (text column). */
  stoneDimScreenX: 0.5,
  stoneLeftDim: 0.35,
  /** Halo strength around the moon and cloud coverage threshold (0..1 fbm). */
  moonHaloStrength: 0.07,
  cloudCover: 0.5,
  /** Fog plane look: mix toward moonlight of the plane tint, noise scale, vertical falloff (per m). */
  fogPlaneMoonMix: 0.008,
  fogPlaneNoiseScale: 0.22,
  fogPlaneFalloff: 0.8,
  /** Fog plane height range (m, world y); the profile fades in from the ground so no ground seam shows. */
  fogPlaneYMin: -0.5,
  fogPlaneYMax: 5,
  /** Height fog: factor at great height (the near-ground factor is 1). */
  fogHeightMin: 0.55,
  /**
   * Banshee quad width / height, and the quad centre in figure units (height 1):
   * negative shifts the quad left so the train can trail down-left. Rim strength,
   * eye-glow size (m) and strength.
   */
  bansheeQuadAspect: 0.62,
  bansheeQuadCenterX: -0.09,
  bansheeRimStrength: 0.9,
  eyeGlowSize: { w: 0.9, h: 0.45 },
  eyeGlowStrength: 0.22,
  /** Rise under the Banshee: radius and height (m). */
  rise: { radius: 6, height: 1.0 },
  /** Candle glow strength. */
  candleStrength: 0.5,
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
