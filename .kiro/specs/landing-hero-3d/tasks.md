# Implementation Plan: landing-hero-3d

## Overview

Three parent tasks, in the order of Requirement 10. Each one ends green on `pnpm --filter web test`, the web typecheck and `pnpm --filter web build`, and becomes one commit (git-workflow.md):
1. Runtime, gate and the static composition. **Stop for checkpoint 1** at `heroT=0.3`.
2. Motion, motes and the signature moment. **Stop for checkpoint 2** at `heroT` 0, 0.62 and 0.99, plus a smoothness check on Rohit's MacBook Air.
3. Tests, Playwright and the final checkpoint.

Fixes made after checkpoint feedback are separate commits. If the hero is not approved by Sun 22 Nov night, this spec's commits are reverted and the Lite_Hero stays (kill rule). All test sub-tasks are required; none is optional.

## Tasks

- [x] 1. Runtime, gate and the static composition
  - [x] 1.1 Add the three.js dependencies
    - `pnpm --filter web add three@0.187.0 --save-exact --ignore-scripts` and `pnpm --filter web add -D @types/three@0.187.0 --save-exact --ignore-scripts`.
    - Check that `apps/web/package.json` shows the exact versions, that no other package was added, and that `minimumReleaseAgeExclude` in `pnpm-workspace.yaml` is unchanged.
    - _Requirements: 8.1_
  - [x] 1.2 Implement the three-free modules `gate.ts`, `freeze.ts` and `art.ts` in `apps/web/lib/landing-hero-3d/`
    - `gate.ts`: `GateInput`, `MIN_LIVE_WIDTH = 768`, `shouldRenderLive`, `detectWebGL2` (probe a `webgl2` context, free it with `WEBGL_lose_context`, false on any throw), as in design.md.
    - `freeze.ts`: `parseHeroT(search, isProduction)`, which returns null in production, when the parameter is missing, when the value is not finite, or when it is outside `[0, 1]`. A value of 1 maps to 0.
    - `art.ts`: `PALETTE` (the six Palette hex values, the only hex literals in the new code) and `ART` with the starting values of design.md (seed, fog, moon screen position, Banshee screen x and height fraction 0.35–0.45, aspect range, FOV, rim width, eye 0.4 / 2.0, bob 0.03 m and 7 cycles per loop, 20° turn, ring, rise 0.5, grave count 20–30, mote counts, field box and zones).
    - These files import nothing except each other. They have no `three`, no Forbidden_Packages and no `₹`.
    - _Requirements: 2.1, 4.1, 4.2, 7.1, 7.2, 7.3, 8.3, 8.4_
  - [x] 1.3 Implement Hero_Canvas and the hero layout
    - `apps/web/components/landing/HeroCanvas.tsx` (`"use client"`, default export): states `off | loading | live`, `null` while `off` (and so on the server). The gate effect reads `detectWebGL2()`, the `(prefers-reduced-motion: reduce)` and `(min-width: 768px)` media queries and `window.innerWidth`, and re-runs on media `change`. The Stage effect calls `import("@/lib/landing-hero-3d/stage")` with the `cancelled` guard from design.md, `frozenPhase = parseHeroT(window.location.search, process.env.NODE_ENV === "production")`, `onFirstFrame → live`, `onContextLost → off`, and `.catch → off`. The `<canvas>` has `aria-hidden="true"`.
    - `apps/web/components/landing/hero-canvas.module.css`: `.canvas` (absolute, `inset: 0`, z-index 0, opacity 0, `transition: opacity 600ms ease`, `pointer-events: none`) and `.visible { opacity: 1 }`. No hex literals.
    - `apps/web/app/(site)/landing/page.tsx`: import `HeroCanvas` and render it inside the Hero after the candle `<div>`. Change nothing else.
    - `apps/web/app/(site)/landing/landing.module.css`: the Hero CSS of design.md. Replace `.hero > *:not(.fog):not(.candle)` with the `.heroTitle, .heroSub, .hero .cta` z-index rule. Add the `.hero::after` scrim (0.75 to 40 %, 0 by 62 %) and the ≥ 768 px block (full-bleed `max-width: none`, column `padding-inline`, `min-height: min(92svh, 900px)`, flex column centred with `align-items: flex-start`, text capped at 50 % of the column). Below 768 px nothing changes.
    - Run `landing-page.test.tsx`, `landing-isolation.test.ts`, `money-lint.test.ts` and `seo.test.ts`. They must pass without edits.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.2, 2.3, 2.4, 3.1, 3.6, 3.8, 3.9, 7.1, 7.2, 7.3_
  - [x] 1.4 Implement the Stage in `apps/web/lib/landing-hero-3d/stage.ts`
    - `createStage(opts): Promise<Stage>` as in design.md. Renderer settings, `compileAsync`, first frame, then `onFirstFrame()`. ResizeObserver → `setSize(w, h, false)`, camera aspect, `scene.resize`. IntersectionObserver plus `visibilitychange` → `setAnimationLoop(tick | null)`. Clock `t += min(dt, 0.1)`. Pixel ratio capped at 1.5 and dropped once to 1.0 when the 60-frame average exceeds 20 ms. `webglcontextlost` → stop and `onContextLost()`. A throw in `tick` → stop, dispose, `onContextLost()`.
    - `dispose()` is idempotent: it stops the loop, disconnects the observers, removes the listeners, calls `scene.dispose()` and `renderer.dispose()`. If `createStage` fails part-way, it disposes what it built and rethrows.
    - Add a `timeline.ts` stub exporting `LOOP_SECONDS`, `loopPhase`, `HeroFrame` and an `IDLE_FRAME`. In this task the Stage always passes `IDLE_FRAME`, so nothing moves.
    - In dev only, log `renderer.info.render.calls` and `renderer.info.render.triangles` once after the first frame.
    - _Requirements: 1.5, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_
  - [x] 1.5 Implement Placement and the static scene
    - `placement.ts`: `layoutGraveyard(seed)` (mulberry32, rejection sampling against the path strip and the Banshee screen band for aspects 1.2–2.6) and `bansheeAnchor(aspect)`, as in design.md. It stays three-free.
    - `shaders/common.ts` (hash, 1/255 dither), `shaders/noise.ts` (new value-noise fbm, nothing copied from meridian), `shaders/sky.ts`, `shaders/fog.ts`, `shaders/banshee.ts`.
    - `graveyard-scene.ts`: `buildGraveyardScene(layout, ART)` with `update`, `resize` and `dispose`. Build the sky (back-side sphere, gradient, 4-octave clouds, moon disc and halo upper right, `renderOrder -1`, `depthTest`/`depthWrite` false), the 4 merged moon-ray quads (screen x ≥ 0.5), 3 far and 2 near fog planes (alpha ≤ 0.12, UV-edge and near-camera fade), the ground and graves (InstancedMesh) with `patchHeightFog`, the trees, fence and gate silhouettes, the candle glow sprite, the Hero_Tombstone (bone, no flare yet), the Banshee SDF quad (hood, head, shoulders, train, hem dissolve, moonlight rim, void hood, two spectral eye slits at idle 0.4) and the eye glow sprite. Set render orders as in design.md. Use no lights and no shadows.
    - Keep every bright element (moon, rays, rim, eyes, Hero_Tombstone, candle glow) at screen x ≥ 0.5.
    - The scene contains nothing from the Avoid list in Requirement 4.3.
    - _Requirements: 4.1, 4.2, 4.3, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.10, 5.11, 5.12, 5.13, 8.2, 8.3, 8.4, 8.5_
  - [x] 1.6 Verify and commit
    - Run `pnpm --filter web test`, the web typecheck and `pnpm --filter web build`. All must be green, with no edits to existing tests.
    - Check by hand with `pnpm --filter web dev`: `/landing` at 375 px shows the Lite_Hero unchanged. With OS reduced motion on there is no canvas. At ≥ 768 px the hero is full-bleed and vertically centred, and the text does not move when the canvas fades in.
    - Commit (for example `feat(web): add landing hero 3D runtime and static graveyard`).
    - _Requirements: 1.4, 2.3, 9.5_
  - [x] 1.7 **Checkpoint 1: stop**
    - Rohit sends Claude screenshots of `/landing?heroT=0.3` (dev). Report the logged draw-call and triangle counts. Do not start task 2 until the look is approved.
    - At this checkpoint, tune the `ART` values, the scrim alpha and its stops. With the DevTools contrast picker on the last line of the sub-line, the reading must be ≥ 4.5:1.
    - If the Banshee is not approved: replace her with eyes in the fog only (two eye slits and a glow behind the gate), keep the rest, and commit that before task 2.
    - _Requirements: 1.6, 10.1, 10.2, 10.4_

- [x] 2. Motion, motes and the signature moment
  - [x] 2.1 Implement `heroTimeline(u)` in `apps/web/lib/landing-hero-3d/timeline.ts`
    - Replace the stub with the full `HeroFrame` and the schedule table of design.md. Every periodic value uses whole cycles per loop (bob `sin(2π·7u)`, sway, `driftAngle = 2πu`). There is no treadmill channel. Flare, turn, eye, ring, resurrect and rise follow the u ranges of the table. Every channel is at idle outside `[0.55, 0.95]`.
    - It stays three-free.
    - _Requirements: 5.1, 5.8, 6.1, 6.2, 6.3, 6.4, 6.5_
  - [x] 2.2 Wire the idle motion into the Stage and scene
    - The Stage passes `heroTimeline(u)` every frame, with `u = frozenPhase ?? loopPhase(t)`.
    - `scene.update` applies the camera sway, the cloud and fog drift by `driftAngle`, and the Banshee hover bob. Graves, ground, fence, gate and trees stay static. It does not allocate.
    - _Requirements: 3.5, 5.1, 5.2, 5.8, 7.1_
  - [x] 2.3 Add the motes in `shaders/motes.ts` and the scene
    - Hem motes: `ART.moteCount` (1,500–2,500) additive `Points`. Each position comes from `(seed, u)` in the vertex shader with phase `fract(seed + k·u)` for whole-number k, size `mix(1, 3, seed) · pixelRatio`.
    - Event motes: `ART.eventMoteCount` `Points`, ember during the flare and spectral during the resurrection, driven by `flare` and `resurrect`.
    - Render order 6.
    - _Requirements: 5.9, 5.11, 6.1, 6.4_
  - [x] 2.4 Implement the signature moment
    - Hero_Tombstone emissive ramp from `flare`, then `resurrect` (ember → spectral) and `rise` (easeOutBack, 0.5 units).
    - Banshee yaw from `turn` × 20°, and eye-slit and eye-glow intensity from `eye`.
    - Wail ring `ringStrength · exp(-pow((dist - ringRadius) / ringWidth, 2))` in the fog (noise offset, spectral tint ≤ `ringTintMax`), the candle glow (bowed outward) and the event motes.
    - Uniform changes only: no new lights and no material or program changes during the event.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_
    - Notes: Sky and fog still read charcoal grey at heroT=0.3; nudge the sky gradient and fog colour toward night #0C0A14 violet (palette only) while keeping the moon backlight. Keep the banshee silhouette, rim and eyes exactly as approved at checkpoint 1.
  - [x] 2.5 Verify and commit
    - Run `pnpm --filter web test`, the web typecheck and `pnpm --filter web build`. All must be green.
    - The dev log shows under 40 draw calls and under 60,000 triangles.
    - Commit (for example `feat(web): animate the landing hero loop and signature moment`).
    - _Requirements: 5.13, 9.5_
  - [x] 2.6 **Checkpoint 2: stop**
    - Rohit sends Claude screenshots of `/landing?heroT=0`, `?heroT=0.62` and `?heroT=0.99` (dev). Check that 0 and 0.99 look the same apart from the slow drift.
    - On Rohit's MacBook Air, confirm in a production build (`pnpm --filter web build && pnpm --filter web start`) that the loop runs at about 60 fps with no visible stutter (Chrome DevTools frame-rate meter). Report the draw-call count.
    - Re-check sub-line contrast ≥ 4.5:1 at `heroT=0.62`.
    - Do not start task 3 until this is approved.
    - Checkpoint 2 feedback (fixed, re-check): a frozen `heroT` uses the live render path with only u fixed (the loop keeps running and re-renders after compile and after every resize); eye glow 2.5× at the peak; wail ring visible in the fog and across the ground (effective tint ≤ 0.35); tombstone fully spectral, out of the fog, with a glow sprite, rise 0.7, held 0.70–0.85, idle by 0.95; a lean (≈ 6° roll + hood-peak shift) instead of the yaw turn; 1,500 soft hem motes drifting up and outward.
    - _Requirements: 1.6, 5.13, 6.2, 6.3, 6.4, 10.1, 10.3_

- [x] 3. Tests, Playwright and the final checkpoint
  - [x] 3.1 Write `apps/web/test/landing-hero-3d-gate.test.ts` and `landing-hero-3d-freeze.test.ts`
    - Gate: the truth table (WebGL off → false; reduced motion → false; width 767 → false; width 768 with WebGL and no reduced motion → true) and **Property 1** (`// Feature: landing-hero-3d, Property 1: The gate is exactly the conjunction`, `numRuns ≥ 100`).
    - Freeze: examples `?heroT=0.62` in dev → 0.62; the same in production → null; `?heroT=1` → 0; `abc`, `1.5`, `-0.1` and missing → null. Plus **Property 4** (`// Feature: landing-hero-3d, Property 4: The freeze is dev-only and bounded`).
    - _Requirements: 2.1, 7.1, 7.2, 7.3, 9.1_
  - [x] 3.2 Write `apps/web/test/landing-hero-3d-timeline.test.ts`
    - The example table from design.md's Data Models at u 0, 0.55, 0.62, 0.75 and 0.99 (ε = 1e-6). Also `loopPhase(40) === 0` and `loopPhase(-1)` in `[0, 1)`.
    - **Property 2** (`// Feature: landing-hero-3d, Property 2: The loop has no seam and stays in range`): channel ranges for any u, `heroTimeline(0)` ≈ `heroTimeline(1 − 1e-9)` for every channel, and idle values outside `[0.55, 0.95]`.
    - _Requirements: 5.1, 5.8, 6.5, 9.3_
  - [x] 3.3 Write `apps/web/test/landing-hero-3d-placement.property.test.ts`
    - **Property 3** (`// Feature: landing-hero-3d, Property 3: Placement is deterministic and keeps the sightlines clear`) over `fc.integer({ min: 0, max: 2 ** 32 - 1 })`: same seed deep-equals, 20–30 graves, no grave in the path strip, no grave in the Banshee screen band at aspects 1.2, 16/9 and 2.6 (static graves, no treadmill sampling), Hero_Tombstone outside the path and the band.
    - Plus `ART.seed` as a fixed example.
    - _Requirements: 5.5, 5.10, 9.2_
  - [x] 3.4 Write `apps/web/test/landing-hero-3d-lint.test.ts`
    - Walk `apps/web` (excluding `node_modules`, `.next`, `test`, `e2e`) with the `listSourceFiles` pattern from `landing-isolation.test.ts`.
    - Check: `three` imported only under `lib/landing-hero-3d/`, with a non-empty file list. `gate`, `freeze`, `timeline`, `placement` and `art` import only each other. `HeroCanvas.tsx` has no static import of `stage`, `graveyard-scene`, `shaders` or `three`, and contains `import("@/lib/landing-hero-3d/stage")`. No Forbidden_Package and no `₹` in `lib/landing-hero-3d/` or `components/landing/`. Hex colour literals in those dirs (`.ts`, `.tsx`, `.css`) only in `art.ts`, each one a Palette value.
    - Each detector gets one positive and one negative inline example, as in `money-lint.test.ts`.
    - _Requirements: 3.1, 4.2, 8.2, 8.3, 8.5, 9.4_
  - [x] 3.5 Write `apps/web/e2e/landing-hero-3d.spec.ts`
    - Fresh context with no cookies: `/landing` responds 200 and the h1 "They forgot your invoice. The taxman won't." is visible.
    - Context with `reducedMotion: "reduce"`: after load and a 1 s wait, `section[aria-label="Hero"] canvas` has count 0.
    - Leave `landing-smoke.spec.ts` unchanged.
    - Run `pnpm --filter web e2e -- landing-hero-3d landing-smoke` when a demo-seeded `DATABASE_URL` is available; otherwise report that it was not run.
    - _Requirements: 9.6_
  - [x] 3.6 Final checkpoint
    - Run `pnpm --filter web test`, the web typecheck and `pnpm --filter web build`. All must be green. `landing-page.test.tsx`, `money-lint.test.ts`, `landing-isolation.test.ts`, `seo.test.ts`, `signin.test.tsx` and `proxy.test.ts` pass with no edits (`git diff --stat` shows none of them).
    - `git diff --stat` since the spec start shows no change to `apps/web/proxy.ts`, `app/(app)/`, other `/landing` sections or `pnpm-workspace.yaml`.
    - Commit (for example `test(web): add landing hero 3D gate, timeline, placement and lint tests`). Ensure all tests pass, ask the user if questions arise.
    - The README line (Requirement 10.5) is written on 23 Nov with the README work, outside this task list.
    - _Requirements: 1.7, 8.1, 9.5, 10.1_

## Notes

- No optional tasks: every test sub-task is required.
- Requirement 10 puts the new tests in task 3. Tasks 1 and 2 are kept green by the existing suite, the typecheck, `next build` and the checkpoint screenshots.
- `timeline.ts` starts as a stub in task 1.4 (`IDLE_FRAME` only) and gets `heroTimeline` in task 2.1, so the static composition at checkpoint 1 has no motion.
- Tasks 2.2, 2.3 and 2.4 all edit `graveyard-scene.ts`, so they run one after another.
- Starting values in `art.ts` and the scrim are tuned at the checkpoints. The tests pin the ranges from the requirements, not the tuned numbers.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "1.4"] },
    { "id": 2, "tasks": ["1.5"] },
    { "id": 3, "tasks": ["1.6"] },
    { "id": 4, "tasks": ["1.7"] },
    { "id": 5, "tasks": ["2.1"] },
    { "id": 6, "tasks": ["2.2"] },
    { "id": 7, "tasks": ["2.3"] },
    { "id": 8, "tasks": ["2.4"] },
    { "id": 9, "tasks": ["2.5"] },
    { "id": 10, "tasks": ["2.6"] },
    { "id": 11, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5"] },
    { "id": 12, "tasks": ["3.6"] }
  ]
}
```
