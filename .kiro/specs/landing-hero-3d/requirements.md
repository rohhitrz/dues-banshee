# Requirements Document

## Introduction

landing-hero-3d gives the `/landing` hero a live three.js background: a moonlit graveyard with a hooded banshee ("The Herald") and a 40-second loop in which one tombstone flares, the banshee wails, and the tombstone resurrects (roadmap section 8b). It is the first frame of the demo video and the Best Startup website. The visual direction is inspired by Rohit's earlier design study (meridian-cinematic-landing); no code is copied from it.

Only the hero changes. Every other `/landing` section, every other route, `/` and the proxy stay as they are. The scene shows no money, dates or legal values, so it holds no claims and cites no rule IDs.

Decisions made while writing this spec:
- **No `next/dynamic` in the page.** `page.tsx` is a server component, and Next.js does not allow `next/dynamic` with `ssr: false` there. The page renders the client component Hero_Canvas directly. Hero_Canvas runs the Live_Gate on the client and only then loads the Stage with a dynamic `import()`. That keeps three.js out of the server bundle and out of the first client chunk, which is what the roadmap's `ssr: false` asks for.
- **Hero_Canvas renders no `<canvas>` on the server.** The canvas mounts only after the Live_Gate passes, so the server HTML of `/landing` matches today's and the existing render test passes unchanged.
- **The dev-only freeze is read on the client.** `landing-isolation.test.ts` bans `process.env` and `searchParams` in `app/(site)/landing` and `lib/landing`. Hero_Canvas lives in `components/landing/` and reads `heroT` from `window.location.search`, guarded by `process.env.NODE_ENV !== "production"`. The page stays request-independent.
- **Hero layout CSS stays in `landing.module.css`** and uses only existing theme variables and colours already in that file. Hex literals in the new 3D code live only in Art_File.

Global rules apply: tests are mandatory and no test task may be marked optional. Size constraint: design.md stays lean and tasks.md follows the roadmap's three tasks with their two screenshot checkpoints.

Non-goals: GSAP, post-processing passes, sound, scroll-driven scenes, 3D in any other section, live render on phones, a pre-rendered poster, text inside WebGL, a debug GUI package, a rigged mesh, cloth simulation, raymarching.

Kill rule: if the checkpoints are not green and the hero does not look good by Sun 22 Nov night, this spec's commits are reverted and the Lite hero stays live.

## Glossary

- **Landing_Page**: the existing server component `apps/web/app/(site)/landing/page.tsx`, served at `/landing`.
- **Hero**: the Landing_Page section with `aria-label="Hero"` holding the h1, sub-line and CTA.
- **Lite_Hero**: the Hero as it renders today, including the aria-hidden fog and candle decoration.
- **Hero_Canvas**: the client component `apps/web/components/landing/HeroCanvas.tsx`.
- **Hero_3D_Dir**: `apps/web/lib/landing-hero-3d/`.
- **Stage**: `apps/web/lib/landing-hero-3d/stage.ts`, which owns the WebGLRenderer and the render loop.
- **Scene_File**: `apps/web/lib/landing-hero-3d/graveyard-scene.ts`, which builds the scene.
- **Art_File**: `apps/web/lib/landing-hero-3d/art.ts`, the only place for colours and tuning numbers.
- **Gate_File**: a module in Hero_3D_Dir that checks WebGL support without importing `three`.
- **Live_Gate**: the pure function `shouldRenderLive({ webgl, reducedMotion, width })`, returning `true` only when `webgl` is `true`, `reducedMotion` is `false` and `width >= 768`.
- **Palette**: night `#0C0A14` and `#07080B`, bone `#ECE7DB`, spectral `#7CE8C0`, ember `#FF8A3D`, moonlight `#F3EBD3`.
- **Loop_Phase**: `u = (t mod 40 s) / 40`, a number in `[0, 1)`.
- **Signature_Moment**: the part of the loop with `u` in `[0.55, 0.85]` (flare, lean, wail ring, resurrection and its hold), settling back to idle by `u = 0.95`.
- **Banshee**: the hooded figure drawn by a 2D SDF on one quad, planted behind the gate in front of the moon disc.
- **Hero_Tombstone**: the one separate tombstone that flares and resurrects during the Signature_Moment.
- **Placement**: the pure function of a seed that returns positions for the tombstones, trees, fence and Hero_Tombstone.
- **Freeze_Param**: the query parameter `heroT=<0..1>` on `/landing`.
- **Forbidden_Packages**: `@dues-banshee/engine`, `@dues-banshee/db`, `@dues-banshee/agent`, `@dues-banshee/voice`.

## Requirements

### Requirement 1: Hero layout and fallback

**User Story:** As a visitor, I want the hero to read the same as today with or without 3D, so that the message and the CTA never depend on WebGL.

#### Acceptance Criteria

1. THE Hero SHALL keep the h1 "They forgot your invoice. The taxman won't.", the sub-line and the "Enter the demo" CTA to `/signin` with today's copy, DOM order and links.
2. WHILE the viewport is at least 768 px wide, THE Hero SHALL place the h1, sub-line and CTA left-aligned in the left half.
3. THE Hero SHALL keep the Lite_Hero fog and candle decoration underneath Hero_Canvas.
4. WHILE no live render has finished its first frame, THE Hero SHALL show the Lite_Hero fog and candle decoration with the layout of Requirement 1.2 (on viewports ≥ 768 px the text is left-aligned in the left half whether or not the live render runs), so that the canvas fading in causes no layout shift.
5. WHEN the Stage has run `renderer.compileAsync` and rendered the first frame, THE Hero_Canvas SHALL fade the canvas in from opacity 0 to 1 over 600 ms.
6. THE Hero SHALL put a dark gradient behind the h1, sub-line and CTA so that each keeps a contrast ratio of at least 4.5:1 against every rendered frame.
7. THE Landing_Page sections other than the Hero, every other route, `/` and `apps/web/proxy.ts` SHALL stay unchanged.

### Requirement 2: Live-render gate

**User Story:** As a visitor on a phone, with reduced motion, or without WebGL, I want no 3D work on my device, so that the page stays fast and calm.

#### Acceptance Criteria

1. THE Gate_File SHALL export the Live_Gate as a pure function and SHALL NOT import `three`.
2. THE Hero_Canvas SHALL evaluate the Live_Gate on the client from WebGL availability, the `prefers-reduced-motion: reduce` media query and the viewport width.
3. IF the Live_Gate returns `false`, THEN THE Hero_Canvas SHALL render no canvas and SHALL NOT load the Stage.
4. THE Hero_Canvas SHALL render no `<canvas>` element during server rendering.

### Requirement 3: Runtime and lifecycle

**User Story:** As a visitor, I want the 3D hero to cost nothing when I cannot see it and to clean up after itself, so that the page does not drain my laptop.

#### Acceptance Criteria

1. THE Hero_Canvas SHALL reach `three` only through a dynamic `import()` of the Stage made after the Live_Gate passes.
2. THE Stage SHALL size the renderer to the canvas box with a ResizeObserver.
3. THE Stage SHALL cap the device pixel ratio at 1.5 and SHALL drop it to 1.0 WHEN the average frame time over 60 frames exceeds 20 ms.
4. THE Stage SHALL render only while the Hero is on screen (IntersectionObserver) and the tab is visible, and SHALL call `setAnimationLoop(null)` otherwise.
5. THE Stage SHALL clamp the per-frame time delta.
6. THE Hero_Canvas SHALL mount and unmount correctly under React StrictMode's double mount, leaving one renderer at most.
7. WHEN the Hero_Canvas unmounts, THE Stage SHALL dispose every geometry, material, texture and the renderer, and SHALL disconnect its observers.
8. IF the WebGL context is lost, THEN THE Hero_Canvas SHALL hide the canvas, leaving the Lite_Hero visible.
9. THE canvas SHALL carry `aria-hidden="true"` and `pointer-events: none`, and THE scene SHALL draw no text.

### Requirement 4: Art direction

**User Story:** As Rohit, I want every colour and tuning number in one file, so that I can tune the look between checkpoints without hunting through shaders.

#### Acceptance Criteria

1. THE Art_File SHALL hold the Palette, the fog density, the moon screen position (upper right), the Banshee height (35–45 % of the viewport, right third), the maximum alpha per fog layer (0.12), the rim width and the eye intensity (idle 0.4, peak 2.0).
2. THE files in Hero_3D_Dir and `apps/web/components/landing/` SHALL contain colour hex literals only in the Art_File, and THE Art_File SHALL contain no colour outside the Palette.
3. THE scene SHALL contain no face, mouth, hands, skull or skin; no red or blood; no jump scare, screen shake, white flash, glitch or chromatic aberration; no fast motion and no Banshee movement toward the camera; no saturated green fills; no cartoon ghost shapes; and no uniform particle blobs.

### Requirement 5: Scene composition

**User Story:** As a judge watching the first frame of the demo, I want a still, moonlit graveyard with a watchful banshee, so that the product's theme lands before a word is read.

#### Acceptance Criteria

1. THE Scene_File SHALL compute every animated value as a pure function of the Loop_Phase.
2. THE camera SHALL stay nearly still with slow sway only, and THE graves, ground, fence, gate and trees SHALL be static; motion SHALL come only from the camera sway, cloud and fog drift, the motes, the Banshee hover bob and the Signature_Moment.
3. THE sky SHALL be a back-side sphere ShaderMaterial with a night gradient, fbm clouds of at most 4 octaves, a large moon disc with a halo sprite in the upper right, and 3–4 faint additive moon-ray quads with streaky noise and edge fades; THE sky SHALL draw first with `depthWrite: false`.
4. THE fog SHALL combine built-in exp2 fog patched with `onBeforeCompile` into height fog (thicker near the ground) and 5 camera-facing fbm fog planes at different depths, each with alpha at most 0.12 and faded at its UV edges and near the camera, so that no plane edge is visible.
5. THE ground SHALL hold 20–30 low-poly tombstones in one InstancedMesh with seeded height and tilt, a few bare-tree and iron-fence silhouettes, and a cemetery gate with a warm candle glow sprite, using custom or Basic materials only, no scene lights and no shadows.
6. THE Banshee SHALL be one yaw billboard quad (plus the lean roll of 6.2) whose fragment shader draws a 2D SDF of hood, head, shoulders and a tapering train joined by smooth unions, warped by 3-octave fbm that grows toward the hem so that the bottom 40 % dissolves into fog.
7. THE Banshee SHALL be filled `#07080B` with a moonlight rim from the SDF edge that is stronger on the moon side, and a void hood interior with two thin horizontal spectral-green eye slits and an additive glow sprite.
8. WHILE the Loop_Phase is outside the Signature_Moment, THE Banshee SHALL only hover-bob by ±3 cm on a 6 s period.
9. THE Banshee SHALL emit 1,500–2,500 additive motes from the hem, 1–3 px in size, with positions computed in the vertex shader from (seed, Loop_Phase).
10. THE Placement SHALL be deterministic for a given seed and SHALL put no tombstone on the path or in front of the Banshee.
11. THE Stage SHALL set the render order explicitly: sky, moon rays, far fog, graves, Banshee, near fog, motes.
12. Every gradient shader SHALL apply 1/255 hash dithering.
13. THE scene SHALL stay under 40 draw calls and 60,000 triangles, with at most 6 full-screen transparent layers.

### Requirement 6: Signature moment

**User Story:** As a judge, I want to see a forgotten invoice come back to life, so that the hero shows what the product does: the banshee calls, the tombstone resurrects.

#### Acceptance Criteria

1. WHEN the Loop_Phase enters the Signature_Moment, THE Hero_Tombstone SHALL flare ember through an emissive ramp with rising ember motes.
2. WHEN the Hero_Tombstone flares, THE Banshee SHALL lean toward it with a 0.8 s ease (about 6° roll about the view axis, hood peak shifted toward the tombstone) and her eye intensity SHALL ramp from 0.4 to 2.0, with the eye glow sprite scaled about 2.5× at the peak.
3. WHEN the eyes peak, THE scene SHALL expand a wail ring `exp(-pow((dist - r) / w, 2))` from the Banshee through the fog and across the ground over about 2.5 s, offsetting the fog noise, tinting it spectral green (effective tint at most 0.35) and bowing the candle glow outward.
4. WHEN the wail ring passes, THE Hero_Tombstone SHALL turn fully spectral-green emissive (not dimmed by fog), with a soft green glow sprite behind it and rising green motes, and rise 0.7 units with easeOutBack; it SHALL hold the green, risen state from `u` 0.70 to 0.85 and settle back to idle by 0.95.
5. THE scene SHALL ease every Signature_Moment value back to idle before the Loop_Phase reaches 1.0, so that every animated value at `u = 0` equals its limit as `u → 1`.
6. THE Signature_Moment SHALL add no lights and SHALL cause no shader recompile.

### Requirement 7: Dev-only freeze

**User Story:** As Rohit, I want to freeze the loop at a chosen phase, so that I can send exact screenshots at each checkpoint.

#### Acceptance Criteria

1. WHILE `process.env.NODE_ENV !== "production"`, WHEN `/landing` has a Freeze_Param with a value in `[0, 1]`, THE Hero_Canvas SHALL hold the Loop_Phase at that value.
2. WHILE `process.env.NODE_ENV === "production"`, THE Hero_Canvas SHALL ignore the Freeze_Param.
3. IF the Freeze_Param is missing, not a number or outside `[0, 1]`, THEN THE Hero_Canvas SHALL run the loop normally.

### Requirement 8: Dependencies and isolation

**User Story:** As the maintainer, I want the 3D code fenced off from the money and legal code, so that the landing page's money rules keep holding.

#### Acceptance Criteria

1. THE `apps/web` package SHALL add `three@0.187.0` as a dependency and `@types/three@0.187.0` as a devDependency, at exact versions, installed with `--ignore-scripts`; no other package SHALL be added and `minimumReleaseAgeExclude` in `pnpm-workspace.yaml` SHALL stay unchanged.
2. THE `three` package SHALL be imported only by files in Hero_3D_Dir, and no other file in `apps/web` SHALL import it.
3. THE files in Hero_3D_Dir and `apps/web/components/landing/` SHALL import none of the Forbidden_Packages and SHALL contain no `₹`.
4. THE files in Hero_3D_Dir and `apps/web/components/landing/` SHALL hold no money, dates or legal values.
5. THE 3D code SHALL live outside `app/(site)/landing` and `lib/landing`, so that the existing landing money-lint scan stays unchanged.

### Requirement 9: Tests

**User Story:** As the maintainer, I want the gate, the placement, the loop and the fences under test, so that a later tweak cannot break the hero or leak into the rest of the app.

#### Acceptance Criteria

1. A unit test SHALL cover the Live_Gate truth table: WebGL off, reduced motion on, width 767 and width 768.
2. A test SHALL check that the Placement returns the same layout for the same seed, counts within the ranges in Requirement 5, nothing on the path and nothing in front of the Banshee.
3. A test SHALL check the Loop_Phase helpers' Signature_Moment values at `u` 0, 0.55, 0.62, 0.75 and 0.99, and that every value at `u = 0` equals its value as `u → 1`.
4. A source-scan test SHALL enforce Requirement 3.1, Requirement 4.2, Requirement 8.2 and Requirement 8.3.
5. THE existing landing render, money-lint, landing-isolation, seo, signin-link and proxy tests SHALL pass unchanged.
6. A Playwright test SHALL check that `/landing` returns 200 with the h1 visible, and that with `reducedMotion: "reduce"` the Hero contains no canvas.

### Requirement 10: Build order and checkpoints

**User Story:** As Rohit, I want to approve the look before motion is built on top of it, so that the time box is spent on a hero I will ship.

#### Acceptance Criteria

1. THE work SHALL proceed in three tasks: (1) runtime, Live_Gate and the static composition with no motion; (2) motion, motes and the Signature_Moment; (3) tests and Playwright.
2. WHEN task 1 is done, THE work SHALL stop for checkpoint 1: screenshots at `heroT=0.3`, sent to Claude before task 2 starts.
3. WHEN task 2 is done, THE work SHALL stop for checkpoint 2: screenshots at `heroT` 0, 0.62 and 0.99, sent to Claude before task 3 starts, and confirm the loop runs smoothly (about 60 fps, no visible stutter) on Rohit's MacBook Air.
4. IF the Banshee is not approved at checkpoint 1, THEN THE scene SHALL replace her with eyes in the fog only (two eye slits and a glow behind the gate) and keep the rest.
5. THE README SHALL gain one line on 23 Nov: the hero's visual direction is inspired by the author's earlier design study; no code is reused.
