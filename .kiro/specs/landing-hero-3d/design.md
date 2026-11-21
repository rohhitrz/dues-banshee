# Design Document: landing-hero-3d

## Overview

landing-hero-3d puts a live three.js graveyard behind the `/landing` hero (roadmap section 8b). The page stays a server component. One client component, Hero_Canvas, decides on the client whether to render live, then loads the three.js code with a dynamic `import()`. Until the first frame is drawn, and whenever the live render is off, the visitor sees the Lite_Hero.

New units:
- `apps/web/components/landing/HeroCanvas.tsx` (+ `hero-canvas.module.css`): the client component.
- `apps/web/lib/landing-hero-3d/`:
  - three-free, unit-tested: `gate.ts`, `freeze.ts`, `timeline.ts`, `placement.ts`, `art.ts`.
  - three-based: `stage.ts`, `graveyard-scene.ts`, `shaders/*.ts` (GLSL strings).

Small edits: `page.tsx` renders `<HeroCanvas />` inside the Hero; `landing.module.css` gets the full-bleed, vertically centred hero at ≥ 768 px and the readability scrim; `apps/web/package.json` gets `three` and `@types/three`.

Design decisions:
- **Three-free modules carry all logic that can be tested.** Gate, freeze parsing, the loop timeline and placement are plain functions with no `three` import, so Vitest runs them in the existing `node` environment. The three-based files only turn their output into GPU state.
- **One timeline function drives everything.** `heroTimeline(u)` returns every animated value for a Loop_Phase. The scene copies these values into uniforms and transforms once per frame. A frozen `heroT` and a live clock go through the same path, so a screenshot at `heroT=0.62` is the frame a visitor sees at 24.8 s.
- **Periodic motion fits the loop exactly.** A value that repeats inside the loop uses a whole number of cycles per 40 s, so `u = 0` and `u → 1` match. That makes the hover bob 7 cycles per loop, a period of 40/7 ≈ 5.71 s. The roadmap's 6 s would leave a seam: 40/6 is not a whole number. Cloud and fog noise drift move the noise domain around a circle (`offset = R·(cos 2πu, sin 2πu)`) instead of in a straight line. Each mote's phase is `fract(seed + k·u)` with a whole number k.
- **The time-only clock removes delta-time bugs.** No value integrates over frames. The Stage advances its clock by `min(dt, 0.1 s)`, so a background-tab pause or a long frame can only delay the loop and can never break the scene state.
- **No layout shift.** The full-bleed layout, the hero height and the scrim apply at ≥ 768 px whether or not the live render runs (Requirement 1.4). The canvas is `position: absolute; inset: 0` and starts at opacity 0.
- **Opaque pass first.** three.js draws opaque objects before transparent ones. The sky (`depthTest: false`, `depthWrite: false`, `renderOrder -1`) and the opaque graves draw in the opaque pass. Moon rays, far fog, Banshee, near fog and motes follow in the transparent pass by explicit `renderOrder`. Depth testing keeps the rays and far fog behind the graves, so the result matches the order in Requirement 5.11.
- **Noise is written fresh.** `shaders/noise.ts` holds a new hash and value-noise fbm. Nothing comes from meridian or an older `lib/three`. `apps/web/lib/three/` does not exist and is not created.

## Architecture

```mermaid
flowchart LR
  page["app/(site)/landing/page.tsx<br/>(server)"] --> hc["components/landing/HeroCanvas.tsx<br/>(client)"]
  hc --> gate["gate.ts<br/>shouldRenderLive, detectWebGL2"]
  hc --> freeze["freeze.ts<br/>parseHeroT"]
  hc -. "import() after gate passes" .-> stage["stage.ts<br/>createStage"]
  stage --> scene["graveyard-scene.ts<br/>buildGraveyardScene"]
  stage --> tl["timeline.ts<br/>heroTimeline(u)"]
  scene --> place["placement.ts<br/>layoutGraveyard(seed)"]
  scene --> shaders["shaders/*.ts"]
  scene --> art["art.ts"]
  stage --> three["three@0.187.0"]
  scene --> three
```

Only `stage.ts`, `graveyard-scene.ts` and `shaders/*.ts` may import `three`. HeroCanvas statically imports only `gate.ts` and `freeze.ts`.

### Hero_Canvas lifecycle

```mermaid
stateDiagram-v2
  [*] --> off: server render / first client render
  off --> loading: gate passes (effect)
  loading --> live: onFirstFrame (opacity 0 → 1, 600 ms)
  loading --> off: import or compileAsync fails
  live --> off: context lost, or gate turns false (media query change)
  loading --> [*]: unmount → cancel + dispose
  live --> [*]: unmount → dispose
```

`off` renders `null`. `loading` and `live` render the `<canvas>`. Only `live` adds the visible class.

## Components and Interfaces

### Files

| File | Change |
|---|---|
| `apps/web/app/(site)/landing/page.tsx` | Import `HeroCanvas` and render it inside the Hero, after the candle `<div>`. No other change. |
| `apps/web/app/(site)/landing/landing.module.css` | Replace `.hero > *:not(.fog):not(.candle)` with `.heroTitle, .heroSub, .hero .cta { position: relative; z-index: 2 }`. Add `.hero::after` (scrim, z-index 1). Add the `@media (min-width: 768px)` Hero rules: full-bleed (`max-width: none`, copy kept in the 1180 px column by `padding-inline`), `min-height: min(92svh, 900px)`, vertically centred flex column, text in the left half of the column. Below 768 px unchanged. |
| `apps/web/components/landing/HeroCanvas.tsx` | New client component, default export. |
| `apps/web/components/landing/hero-canvas.module.css` | New. `.canvas` (absolute, inset 0, z-index 0, opacity 0, `transition: opacity 600ms ease`, `pointer-events: none`), `.visible { opacity: 1 }`. |
| `apps/web/lib/landing-hero-3d/{gate,freeze,timeline,placement,art}.ts` | New, three-free. |
| `apps/web/lib/landing-hero-3d/{stage,graveyard-scene}.ts`, `shaders/{noise,sky,fog,banshee,motes,common}.ts` | New, three-based. |
| `apps/web/package.json` | `three: "0.187.0"`, `@types/three: "0.187.0"` (dev), via `pnpm --filter web add three@0.187.0 --save-exact --ignore-scripts` and the same with `-D` for the types. |
| `apps/web/test/landing-hero-3d-{gate,freeze,timeline}.test.ts`, `landing-hero-3d-placement.property.test.ts`, `landing-hero-3d-lint.test.ts` | New tests. |
| `apps/web/e2e/landing-hero-3d.spec.ts` | New Playwright test. `landing-smoke.spec.ts` stays unchanged. |

### Gate (`gate.ts`)

```ts
export interface GateInput { webgl: boolean; reducedMotion: boolean; width: number }
export const MIN_LIVE_WIDTH = 768;
export function shouldRenderLive({ webgl, reducedMotion, width }: GateInput): boolean {
  return webgl && !reducedMotion && width >= MIN_LIVE_WIDTH;
}
/** WebGL2 only: three r187's WebGLRenderer needs it. Frees the probe context at once. */
export function detectWebGL2(): boolean { /* document.createElement("canvas").getContext("webgl2"),
  then getExtension("WEBGL_lose_context")?.loseContext(); false on any throw */ }
```

HeroCanvas reads `matchMedia("(prefers-reduced-motion: reduce)")` and `matchMedia("(min-width: 768px)")` (passing `window.innerWidth` as `width`). It listens for `change` on both media queries and re-runs the gate, so turning on reduced motion or narrowing the window stops the live render.

### Freeze (`freeze.ts`)

```ts
/** Frozen Loop_Phase from `?heroT`, or null. Ignored when isProduction. */
export function parseHeroT(search: string, isProduction: boolean): number | null
```

The function returns `null` when `isProduction` is true, the parameter is missing, `Number(value)` is not finite, or the value is outside `[0, 1]`. A value of 1 maps to `u = 0`, the same frame. HeroCanvas calls it with `window.location.search` and `process.env.NODE_ENV === "production"`, which Next.js inlines at build time.

### HeroCanvas (`HeroCanvas.tsx`)

```tsx
"use client";
export default function HeroCanvas() {
  // state: "off" | "loading" | "live"; canvasRef
  // effect A: evaluate gate (+ media-query listeners) → setLive(bool)
  // effect B (when gate is true and the canvas is mounted):
  //   let cancelled = false; let stage: Stage | null = null;
  //   import("@/lib/landing-hero-3d/stage")
  //     .then(({ createStage }) => cancelled ? null : createStage({ canvas, frozenPhase, onFirstFrame, onContextLost }))
  //     .then((s) => { if (cancelled) s?.dispose(); else stage = s; })
  //     .catch(() => setState("off"));
  //   return () => { cancelled = true; stage?.dispose(); };
  return state === "off" ? null : <canvas ref={canvasRef} aria-hidden="true" className={…} />;
}
```

Under StrictMode, the first effect run is cleaned up before the import resolves. `cancelled` then stops `createStage`, or disposes a Stage that finished anyway, so at most one renderer lives at a time (Requirement 3.6). `onContextLost` sets the state to `off`, which removes the canvas and leaves the Lite_Hero.

### Stage (`stage.ts`)

```ts
export interface StageOptions {
  canvas: HTMLCanvasElement;
  frozenPhase: number | null;
  onFirstFrame(): void;
  onContextLost(): void;
}
export interface Stage { dispose(): void }
export async function createStage(opts: StageOptions): Promise<Stage>
```

- Renderer: `new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "default" })`, `outputColorSpace = SRGBColorSpace`, no tone mapping, clear colour night `#0C0A14` from Art_File, `setPixelRatio(min(devicePixelRatio, 1.5))`.
- Build: `buildGraveyardScene(layoutGraveyard(ART.seed), ART)`, then `await renderer.compileAsync(scene, camera)`, render one frame at the start phase, `onFirstFrame()`.
- Size: a ResizeObserver on the canvas calls `renderer.setSize(w, h, false)`, updates `camera.aspect` and calls `scene.resize(aspect)`, which re-anchors the moon and the Banshee.
- Loop: `renderer.setAnimationLoop(tick)` only while `intersecting && document.visibilityState === "visible"`. An IntersectionObserver on the canvas and a `visibilitychange` listener update both flags. Otherwise it calls `setAnimationLoop(null)`.
- Clock: `t += min(dt, 0.1)`. `u = frozenPhase ?? (t mod 40) / 40`. `scene.update(heroTimeline(u))`, then `renderer.render`.
- Performance: a 60-frame ring buffer of frame times. The first time its average exceeds 20 ms, the pixel ratio drops to 1.0 and stays there, so it never flips back and forth.
- Context loss: a `webglcontextlost` listener stops the loop and calls `onContextLost()`. There is no restore path.
- Errors: an exception thrown in `tick` stops the loop, disposes the Stage and calls `onContextLost()`.
- `dispose()` is idempotent. It stops the loop, disconnects both observers, removes the listeners, calls `scene.dispose()` (every geometry, material and texture it created) and `renderer.dispose()`.

### Timeline (`timeline.ts`)

```ts
export const LOOP_SECONDS = 40;
export function loopPhase(tSeconds: number): number          // ((t mod 40) + 40) mod 40 / 40
export interface HeroFrame {
  u: number;
  bob: number;          // metres, ART.bobAmplitude · sin(2π·7u)  (±0.03)
  sway: { x: number; y: number };   // camera, whole cycles per loop
  driftAngle: number;   // 2πu, for cloud and fog noise offsets
  flare: number;        // 0..1 ember on Hero_Tombstone
  turn: number;         // 0..1 lean: × ART.bansheeLeanDeg (6° roll) and ART.bansheeHoodShift
  eye: number;          // ART.eyeIdle (0.4) .. ART.eyePeak (2.0)
  ringRadius: number;   // 0..ART.ringMaxRadius
  ringStrength: number; // 0..1 (envelope)
  resurrect: number;    // 0..1 ember → spectral mix on Hero_Tombstone
  rise: number;         // 0..0.7 units, easeOutBack
}
export function heroTimeline(u: number): HeroFrame
```

Schedule (u; seconds at 40 s/loop). Every ramp uses the smoothstep easing except `rise`:

| Channel | 0 → 0.55 | 0.55–0.58 | 0.58–0.60 | 0.60–0.6725 | 0.6725–0.70 | 0.70–0.75 | 0.75–0.85 | 0.85–0.95 | 0.95 → 1 |
|---|---|---|---|---|---|---|---|---|---|
| flare | 0 | 0 → 1 | 1 | 1 | 1 → 0 | 0 | 0 | 0 | 0 |
| turn (lean) | 0 | 0 | 0 → 1 (0.8 s) | 1 | 1 | 1 → 0 | 0 | 0 | 0 |
| eye | 0.4 | 0.4 | 0.4 → 2.0 | 2.0 | 2.0 | 2.0 → 0.4 | 0.4 | 0.4 | 0.4 |
| ringRadius / ringStrength | 0 | 0 | 0 | expands over 2.9 s; strength fades in then out | 0 | 0 | 0 | 0 | 0 |
| resurrect | 0 | 0 | 0 | 0 | 0 → 1 | 1 (hold) | 1 (hold) | 1 → 0 | 0 |
| rise | 0 | 0 | 0 | 0 | 0 → 0.7 easeOutBack | 0.7 (hold) | 0.7 (hold) | 0.7 → 0 | 0 |

The tombstone holds the full green, risen state from 0.70 to 0.85 (6 s), then settles back between 0.85 and 0.95, so every value is back to idle before u = 1 (Requirement 6.5). Checkpoint 2 changes: `turn` drives a lean (the quad rolls about 6° around the view axis, pivot at her base, and the hood peak shifts `ART.bansheeHoodShift` toward the tombstone) instead of the 20° yaw. At the eye peak the eye glow sprite scales `ART.eyeGlowPeakScale` (2.5×) and gains `ART.eyeGlowPeakGain`. While `resurrect > 0` the tombstone's height fog is cut by `ART.heroResurrectFogCut · resurrect` and a spectral glow sprite sits just behind it. The candle bow and the fog tint are not separate channels. Shaders derive them from `ringRadius` and `ringStrength` at their own position.

### Placement (`placement.ts`)

```ts
export interface Grave { x: number; z: number; height: number; tiltRad: number; yawRad: number }
export interface Layout {
  graves: Grave[];                       // 20–30, static
  trees: { x: number; z: number; height: number }[];
  fence: { x0: number; x1: number; z: number }[];
  heroTombstone: { x: number; z: number };
  gate: { x: number; z: number };
  path: { xMin: number; xMax: number };  // strip from camera to gate
}
export function bansheeAnchor(aspect: number): { x: number; y: number; z: number }
export function layoutGraveyard(seed: number): Layout   // mulberry32(seed), rejection sampling
```

- Candidates are drawn in the field box from Art_File. A grave is rejected if its x lies in the path strip, or if it projects into the Banshee's screen band. The band is the Banshee's screen x range widened by a margin, for every aspect in `[ART.minAspect, ART.maxAspect]` (1.2–2.6). Sampling stops when the target count, itself drawn from 20–30, is reached, or after a fixed number of tries. The test pins that every seed reaches at least 20.
- `bansheeAnchor(aspect)` puts the Banshee at screen x ≈ `ART.bansheeScreenX` (right third) for the given aspect at the fixed vertical FOV. `scene.resize` calls it, and Placement uses it for the band.
- The graves, hero tombstone, gate, trees and fence are static (no treadmill). The backdrop pieces are placed by the same seeded generator in fixed zones from Art_File.

### Scene (`graveyard-scene.ts`)

```ts
export interface GraveyardScene {
  scene: Scene; camera: PerspectiveCamera;
  update(frame: HeroFrame): void;   // uniforms + transforms only, no allocation
  resize(aspect: number): void;
  dispose(): void;
}
export function buildGraveyardScene(layout: Layout, art: typeof ART): GraveyardScene
```

| Object (renderOrder) | Build | Draw calls |
|---|---|---|
| Sky (−1) | Back-side `SphereGeometry(…, 32, 16)` + ShaderMaterial: night gradient, 4-octave fbm clouds offset by `driftAngle`, moon disc + halo in one shader at the moon direction from `resize` | 1 |
| Moon rays (1) | 4 quads merged into one BufferGeometry, additive, streak noise, edge fades, kept at screen x ≥ 0.5 | 1 |
| Far fog (2) | 3 camera-facing planes, fbm (3 octaves) + UV-edge and near-camera fade, alpha ≤ `ART.fogLayerMaxAlpha`, ring uniforms | 3 |
| Ground (0, opaque) | Plane, MeshBasicMaterial with patched height fog, static procedural darkening | 1 |
| Graves (0, opaque) | InstancedMesh of a low-poly tombstone (≈ 40 tris), static per-instance matrices | 1 |
| Hero tombstone (0) | One mesh, ShaderMaterial with `flare` / `resurrect` emissive uniforms and the same fog patch | 1 |
| Trees, fence, gate (0) | Silhouettes merged per kind | 3 |
| Candle glow (3) | Additive sprite, offset and scale bowed by the ring | 1 |
| Banshee (4) | One quad, SDF fragment shader, camera-facing yaw plus a lean roll and hood-peak shift from `turn` | 1 |
| Eye glow (4) | Additive sprite, intensity and scale (up to 2.5×) from `eye` | 1 |
| Resurrection glow (3) | Additive spectral sprite behind the Hero_Tombstone, intensity from `resurrect`, hidden while idle | 1 |
| Near fog (5) | 2 planes, as far fog | 2 |
| Motes (6) | `Points`: 1,500 hem motes (`ART.moteCount`) + 160 event motes, positions in the vertex shader from `(seed, u)`, `gl_PointSize = mix(1, 3, seed) · pixelRatio` (hem motes 1.6–3 px), round Gaussian falloff. Hem motes spawn inside the dissolving hem band and drift slowly up and outward, never down | 2 |

About 18 draw calls and under 10k triangles, inside the budget of 40 and 60k. The full-screen transparent layers are the 5 fog planes, against a limit of 6.

- **Height fog:** one `patchHeightFog(material)` applies `onBeforeCompile` to replace `fog_vertex` / `fog_fragment` with exp2 fog times a height factor from a world-position varying. It sets one shared `customProgramCacheKey`, so all patched materials share one program.
- **Banshee shader:** in quad UV space, `opSmoothUnion` of the hood (ellipse), head (circle), shoulders (rounded box) and train (tapered trapezoid). The domain is warped by 3-octave fbm whose amplitude rises from `ART.warpTop` to `ART.warpHem` over the bottom 30 %. Alpha also fades to 0 across that band. Fill is night `#07080B`. The rim uses `smoothstep` on `-d` within `ART.rimWidth`, times `max(0, dot(sdfNormal, moonDir2D))`, plus a small base. The hood void is a second SDF inset. The eye slits are two thin ellipses inside the void, spectral × `eye`.
- **Wail ring:** fog, ground, candle and event-mote shaders share `ring = ringStrength · exp(-pow((dist - ringRadius) / ART.ringWidth, 2))`, with `dist` measured from the Banshee anchor in world xz. In fog, `ring` offsets the noise domain and adds a soft spectral glow inside the band as light (premultiplied output; the plane's alpha stays ≤ 0.12). Each plane adds a share of `ART.ringTintMax` (0.35), so overlapping bands stay within it. The ground mixes toward spectral inside the band after its fog, so the band visibly sweeps across it. Both fade out left of screen x 0.5, and the fills never turn saturated green.
- **Dithering:** every gradient shader ends with `color += (hash12(gl_FragCoord.xy) - 0.5) / 255.0` from `shaders/common.ts`.
- **No lights, no shadows.** Every material is Basic or Shader. The signature moment only changes uniforms, so no program recompiles (Requirement 6.6).

### Art (`art.ts`)

```ts
export const PALETTE = { night: "#0C0A14", nightDeep: "#07080B", bone: "#ECE7DB",
  spectral: "#7CE8C0", ember: "#FF8A3D", moonlight: "#F3EBD3" } as const;
export const ART = {
  seed: 1031, fogDensity: 0.045, fogHeightFalloff: 0.35, fogLayerMaxAlpha: 0.12,
  moonScreen: { x: 0.8, y: 0.74 }, bansheeScreenX: 0.8, bansheeHeightFrac: 0.4,   // 35–45 %
  minAspect: 1.2, maxAspect: 2.6, vFovDeg: 35, rimWidth: 0.025,
  eyeIdle: 0.4, eyePeak: 2.0, bobAmplitude: 0.03, bobCyclesPerLoop: 7, bansheeLeanDeg: 6,
  ringMaxRadius: 14, ringWidth: 1.6, ringTintMax: 0.35, riseUnits: 0.7,
  graveCount: { min: 20, max: 30 }, moteCount: 1500, eventMoteCount: 160, /* field box, zones, warpTop/Hem … */
} as const;
```

These are starting values that get tuned at checkpoint 1. The tests pin the ranges from the requirements, not these exact numbers.

### Hero CSS (`landing.module.css`)

The Hero shares the `.section, .sectionAlt, .hero` base rule (`max-width: 1180px`, centred, `padding-inline: clamp(20px, 5vw, 48px)`). At ≥ 768 px the Hero overrides it to run full-bleed. Below 768 px nothing changes.

```css
/* Copy above the canvas (z 0) and the scrim (z 1). Replaces .hero > *:not(.fog):not(.candle). */
.heroTitle, .heroSub, .hero .cta { position: relative; z-index: 2; }

.hero::after {               /* readability scrim, ≥ 768 px only */
  content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none; display: none;
  background: linear-gradient(90deg, rgba(7, 8, 11, 0.75) 0%, rgba(7, 8, 11, 0.75) 40%, rgba(7, 8, 11, 0) 62%);
}

@media (min-width: 768px) {
  .hero {
    max-width: none;                                   /* full page width */
    padding-inline: max(clamp(20px, 5vw, 48px), calc((100% - 1180px) / 2));   /* copy stays in the 1180 px column */
    min-height: min(92svh, 900px);
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;                           /* keeps the CTA at its own width */
    text-align: left;
  }
  .hero::after { display: block; }
  .heroTitle { max-width: min(820px, 50%); }
  .heroSub { max-width: min(560px, 50%); }            /* left half of the column, existing caps kept */
}
```

- **Full-bleed layers:** the fog (`left: -15%; right: -15%`), the candle, the canvas (`inset: 0`) and the scrim (`inset: 0`) are absolutely positioned inside the Hero, so at ≥ 768 px they cover the full page width and no vertical edge shows on wide screens. `.hero { overflow: hidden }` stays, so the fog's overhang causes no horizontal scroll. The border-top of the following sections is unchanged.
- **Centring:** the flex column centres the h1, sub-line and CTA vertically inside `min(92svh, 900px)`. The existing `padding-block` still applies, so short viewports grow the Hero instead of clipping it. The fog, candle, canvas and scrim are absolute, so they are not flex items.
- **No layout shift:** none of these rules depends on the live render (Requirement 1.4).
- **Starting values:** the scrim alpha (0.75) and its stops (40 %, 62 %) are tuned at checkpoint 1.

**Contrast bound** (Requirement 1.6). The worst case is the scene drawing moonlight `#F3EBD3`, the brightest Palette colour, directly behind the text.
- **Full-alpha zone (0–40 % of the width).** At alpha 0.75 of `#07080B` over `#F3EBD3`, the composite is about rgb(66, 65, 61), relative luminance about 0.053. The sub-line `#c9c4b7` (luminance about 0.55) gives about 5.9:1. The bone h1 (about 0.80) gives about 8.3:1. The CTA sets its own background. 4.5:1 holds for any colour the scene can draw, down to a scrim alpha of about 0.69.
- **Fade zone (40–50 %).** The text column ends at or before 50 % of the width: `max-width: 50%` of the content box plus symmetric padding puts its widest right edge at the centre. There the scrim falls from 0.75 to about 0.41. At 0.41, 4.5:1 for the sub-line holds only while the scene behind it stays at or below sRGB grey ≈ 130 (luminance ≈ 0.22). Art direction keeps every bright element in the right half (moon, moon rays, Banshee rim, eyes, motes, Hero_Tombstone and candle glow at screen x ≥ 0.5). The left half then holds only night sky, ground, graves and fog at alpha ≤ 0.12 per layer, all far below that grey.
- **Checkpoint check.** At checkpoint 1 (`heroT=0.3`) and checkpoint 2 (`heroT=0.62`, wail ring at its widest), the DevTools contrast picker on the last line of the sub-line must read ≥ 4.5:1. If it does not, move the 40 % stop right before lowering anything else.
- `rgba(7, 8, 11, …)` is the existing `#07080b` already used in this file.

## Data Models

No database, API, env var or persisted data. The types are `GateInput`, `HeroFrame`, `Layout` and `Grave` above, all plain values.

Expected timeline values (pinned by tests, ε = 1e-6):

| u | flare | turn | eye | ringStrength | resurrect | rise |
|---|---|---|---|---|---|---|
| 0 | 0 | 0 | 0.4 | 0 | 0 | 0 |
| 0.55 | 0 | 0 | 0.4 | 0 | 0 | 0 |
| 0.62 | 1 | 1 | 2.0 | > 0 | 0 | 0 |
| 0.75 | 0 | 0 | 0.4 | 0 | 1 | 0.7 |
| 0.99 | 0 | 0 | 0.4 | 0 | 0 | 0 |

## Correctness Properties

*A property is a characteristic or behaviour that should hold true across all valid executions of a system. It is a formal statement about what the system should do and works as a bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: The gate is exactly the conjunction

*For any* `webgl`, `reducedMotion` and integer `width` in `[0, 4000]`, `shouldRenderLive` returns `webgl && !reducedMotion && width >= 768`.

**Validates: Requirements 2.1, 9.1**

### Property 2: The loop has no seam and stays in range

*For any* u in `[0, 1)`, every `HeroFrame` channel lies in its range (eye in `[0.4, 2.0]`, turn, flare, resurrect and ringStrength in `[0, 1]`, rise in `[0, 0.7 + overshoot]`, |bob| ≤ 0.03). *For every* channel, `heroTimeline(0)` equals `heroTimeline(1 − 1e-9)` within 1e-6. *For any* u outside `[0.55, 0.95]`, flare, turn, ringStrength, resurrect and rise are 0 and eye is 0.4.

**Validates: Requirements 5.1, 5.8, 6.5, 9.3**

### Property 3: Placement is deterministic and keeps the sightlines clear

*For any* 32-bit seed, `layoutGraveyard(seed)` deep-equals a second call with the same seed. It has 20–30 graves. No grave's x lies in the path strip. For aspects 1.2, 16/9 and 2.6, no grave projects into the Banshee's screen band. The hero tombstone lies outside the path and the band.

**Validates: Requirements 5.10, 9.2**

### Property 4: The freeze is dev-only and bounded

*For any* string value of `heroT`, `parseHeroT` returns `null` when `isProduction` is true. Otherwise it returns `Number(value)` only if that is finite and in `[0, 1]` (1 maps to 0), and `null` otherwise.

**Validates: Requirements 7.1, 7.2, 7.3**

## Error Handling

| Case | Behaviour |
|---|---|
| No WebGL2, reduced motion, width < 768 | Gate false. No canvas, no import. The Lite_Hero shows. |
| Dynamic import fails (chunk load error) | `.catch` sets the state to `off`. The Lite_Hero shows. |
| `compileAsync` or the first render throws | `createStage` disposes what it built and rethrows, so the same `.catch` applies. |
| WebGL context lost | Loop stopped, `onContextLost` → `off`. No restore. |
| Exception inside `tick` | Loop stopped, Stage disposed, `off`. |
| Unmount during import (StrictMode, navigation) | `cancelled` stops or disposes the late Stage. |
| Slow GPU (60-frame average > 20 ms) | Pixel ratio drops to 1.0 once. |
| Tab hidden or hero scrolled away | `setAnimationLoop(null)` until visible again. |

None of these reaches the visitor as an error. The worst case is the Lite_Hero, which is today's page.

## Testing Strategy

Vitest runs via `pnpm --filter web test` (`node` environment, `fast-check` from the root devDependencies). Playwright runs via `pnpm --filter web e2e`, against a production build.

**Property tests** (`{ numRuns: 100 }` minimum, each tagged `// Feature: landing-hero-3d, Property N: <title>`):
- `landing-hero-3d-gate.test.ts`: Property 1, plus the example truth table from Requirement 9.1: WebGL off → false; reduced motion → false; width 767 → false; width 768 with WebGL and no reduced motion → true.
- `landing-hero-3d-timeline.test.ts`: Property 2, plus the example table in Data Models at u 0, 0.55, 0.62, 0.75 and 0.99, and `loopPhase(40) === 0`, `loopPhase(-1)` in range.
- `landing-hero-3d-placement.property.test.ts`: Property 3 over `fc.integer({ min: 0, max: 2 ** 32 - 1 })`, plus `ART.seed` as a fixed example.
- `landing-hero-3d-freeze.test.ts`: Property 4, plus examples: `?heroT=0.62` dev → 0.62; the same in production → null; `?heroT=abc`, `?heroT=1.5`, `?heroT=-0.1` → null.

**Source scan** `landing-hero-3d-lint.test.ts` (Requirement 9.4). It walks `apps/web` excluding `node_modules`, `.next`, `test` and `e2e`, and reuses the `listSourceFiles` pattern from `landing-isolation.test.ts`. Each detector gets a positive and a negative example, as in `money-lint.test.ts`:
- Every file whose source matches `from "three"`, `from "three/…"` or `import("three…")` lies under `lib/landing-hero-3d/`, and the list is not empty.
- `gate.ts`, `freeze.ts`, `timeline.ts`, `placement.ts` and `art.ts` import no `three` and import only each other.
- `HeroCanvas.tsx` has no static import of `stage`, `graveyard-scene`, `shaders` or `three`, and contains `import("@/lib/landing-hero-3d/stage")`.
- No file in `lib/landing-hero-3d/` or `components/landing/` imports a Forbidden_Package or contains `₹`.
- Within `lib/landing-hero-3d/` and `components/landing/`, hex colour literals (`#[0-9a-fA-F]{3,8}\b` in `.ts`, `.tsx` and `.css`) appear only in `art.ts`, and every one of them is a Palette value.

**Unchanged and must pass** (Requirement 9.5): `landing-page.test.tsx`, `money-lint.test.ts`, `landing-isolation.test.ts`, `seo.test.ts`, `signin.test.tsx`, `proxy.test.ts`, and `tsc --noEmit`. The render test still passes because HeroCanvas renders `null` on the server.

**Playwright** `apps/web/e2e/landing-hero-3d.spec.ts` (Requirement 9.6):
- `/landing` responds 200 and the h1 is visible.
- In a context with `reducedMotion: "reduce"`, after load and a 1 s wait, `section[aria-label="Hero"] canvas` has count 0.

No positive WebGL test: headless Chromium's software WebGL varies by machine, and the checkpoints cover the live render.

**Manual checkpoints** (Requirement 10): screenshots from `pnpm --filter web dev` at `/landing?heroT=0.3` (checkpoint 1), then at `heroT` 0, 0.62 and 0.99. At checkpoint 2, also confirm about 60 fps with no visible stutter on Rohit's MacBook Air (Chrome DevTools frame-rate meter) and a draw-call count under 40 (`renderer.info.render.calls`, logged once in dev).
