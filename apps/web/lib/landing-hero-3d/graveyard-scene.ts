/**
 * The /landing hero graveyard scene (landing-hero-3d, Requirement 5).
 *
 * Static composition (task 1.5): sky + moon, moon rays, 3 far and 2 near fog
 * planes, ground, InstancedMesh graves, trees, fence, gate, the Banshee's rise,
 * candle glow, hero tombstone, the Banshee SDF quad and her eye glow. No
 * lights, no shadows, no textures: every material is Basic or Shader.
 *
 * Render order (Requirement 5.11, design.md "Opaque pass first"):
 *   sky -1 (opaque pass, no depth) → graves/ground/props 0 (opaque) →
 *   moon rays 1 → far fog 2 → candle 3 → Banshee + eye glow 4 → near fog 5 →
 *   hem and event motes 6.
 *
 * `update` copies HeroFrame values into uniforms and transforms (no
 * allocation): camera sway, circular cloud/fog noise drift and the Banshee
 * hover bob (task 2.2), and the signature moment (task 2.4): hero tombstone
 * flare → resurrection (full spectral, fog cut, green glow sprite) and rise,
 * the Banshee's lean toward it and the eye surge (slits + glow sprite scale
 * and gain), and the wail ring in the fog, across the ground, in the candle
 * glow and the event motes. Graves, ground, fence, gate and trees are static.
 */
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  FogExp2,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PALETTE, type Art } from "./art";
import { bansheeAnchor, mulberry32, type Layout } from "./placement";
import type { HeroFrame } from "./timeline";
import { BANSHEE_FRAGMENT, BANSHEE_VERTEX } from "./shaders/banshee";
import { FOG_PLANE_FRAGMENT, FOG_PLANE_VERTEX, patchHeightFog } from "./shaders/fog";
import { EVENT_MOTES_VERTEX, HEM_MOTES_VERTEX, MOTES_FRAGMENT } from "./shaders/motes";
import {
  GLOW_FRAGMENT,
  GLOW_VERTEX,
  GROUND_FRAGMENT,
  GROUND_VERTEX,
  STONE_FRAGMENT,
  STONE_VERTEX,
} from "./shaders/props";
import { RAYS_FRAGMENT, RAYS_VERTEX, SKY_FRAGMENT, SKY_VERTEX } from "./shaders/sky";

export interface GraveyardScene {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Uniforms + transforms only, no allocation. */
  update(frame: HeroFrame): void;
  resize(aspect: number): void;
  /** Keeps mote sizes in device pixels in step with the renderer's pixel ratio. */
  setPixelRatio(pixelRatio: number): void;
  dispose(): void;
}

const DEG = Math.PI / 180;
const UP = new Vector3(0, 1, 0);

/** Unit tombstone: 0.6 m wide, arched top at y = 1, 0.14 m deep, base at y = 0. */
function tombstoneGeometry(): BufferGeometry {
  const s = new Shape();
  s.moveTo(-0.3, 0);
  s.lineTo(0.3, 0);
  s.lineTo(0.3, 0.7);
  s.absarc(0, 0.7, 0.3, 0, Math.PI, false);
  s.lineTo(-0.3, 0);
  const g = new ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -0.07);
  return g;
}

/** Bare tree from thin open cylinders; branches seeded per tree. */
function treeGeometry(x: number, z: number, height: number, seed: number): BufferGeometry[] {
  const rng = mulberry32(seed);
  const parts: BufferGeometry[] = [];
  const q = new Quaternion();
  const addBranch = (base: Vector3, dir: Vector3, length: number, radius: number, depth: number): void => {
    const c = new CylinderGeometry(radius * 0.55, radius, length, 4, 1, true);
    c.translate(0, length / 2, 0);
    q.setFromUnitVectors(UP, dir);
    c.applyQuaternion(q);
    c.translate(base.x, base.y, base.z);
    parts.push(c);
    if (depth <= 0) return;
    const children = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < children; i += 1) {
      const along = 0.55 + rng() * 0.45;
      const start = base.clone().addScaledVector(dir, length * along);
      const spread = (25 + rng() * 25) * DEG;
      const around = rng() * Math.PI * 2;
      const perp = new Vector3(Math.cos(around), 0, Math.sin(around)).cross(dir).normalize();
      if (perp.lengthSq() < 1e-6) perp.set(1, 0, 0);
      const childDir = dir.clone().applyAxisAngle(perp, spread);
      childDir.y = Math.max(childDir.y, 0.15);
      childDir.normalize();
      addBranch(start, childDir, length * (0.55 + rng() * 0.2), radius * 0.6, depth - 1);
    }
  };
  const lean = new Vector3((rng() - 0.5) * 0.25, 1, (rng() - 0.5) * 0.15).normalize();
  addBranch(new Vector3(x, -0.1, z), lean, height * 0.45, 0.09 + height * 0.015, 3);
  return parts;
}

function fenceGeometry(layout: Layout, art: Art): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const h = art.fence.height;
  for (const run of layout.fence) {
    const len = run.x1 - run.x0;
    const posts = Math.max(2, Math.round(len / 0.32));
    for (let i = 0; i <= posts; i += 1) {
      const x = run.x0 + (len * i) / posts;
      const post = new BoxGeometry(0.03, h, 0.03);
      post.translate(x, h / 2, run.z);
      parts.push(post);
      const tip = new ConeGeometry(0.03, 0.09, 4);
      tip.translate(x, h + 0.045, run.z);
      parts.push(tip);
    }
    for (const y of [0.18, h - 0.14]) {
      const rail = new BoxGeometry(len, 0.03, 0.03);
      rail.translate(run.x0 + len / 2, y, run.z);
      parts.push(rail);
    }
  }
  return parts;
}

/** Height of the gate post cap top (m); the candle sits on the right post. */
function gateCapTop(art: Art): number {
  return art.gate.height - 0.4 + 0.12;
}

function gateGeometry(layout: Layout, art: Art): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const { x, z } = layout.gate;
  const half = art.gate.width / 2;
  const pillarH = art.gate.height - 0.4;
  for (const px of [x - half, x + half]) {
    const pillar = new BoxGeometry(0.4, pillarH, 0.4);
    pillar.translate(px, pillarH / 2, z);
    parts.push(pillar);
    const cap = new BoxGeometry(0.5, 0.12, 0.5);
    cap.translate(px, pillarH + 0.06, z);
    parts.push(cap);
    if (px > x) continue; // the right post carries the candle instead of a finial
    const finial = new ConeGeometry(0.22, 0.28, 4);
    finial.rotateY(Math.PI / 4);
    finial.translate(px, pillarH + 0.26, z);
    parts.push(finial);
  }
  const inner = half - 0.2;
  const archBase = art.gate.height - inner;
  const arch = new TorusGeometry(inner, 0.035, 3, 12, Math.PI);
  arch.translate(x, archBase, z);
  parts.push(arch);
  const barTop = archBase + 0.05;
  const bars = Math.round((inner * 2) / 0.15);
  for (let i = 1; i < bars; i += 1) {
    const bx = x - inner + (inner * 2 * i) / bars;
    const bar = new BoxGeometry(0.022, barTop, 0.022);
    bar.translate(bx, barTop / 2, z);
    parts.push(bar);
  }
  for (const y of [0.3, barTop - 0.25]) {
    const rail = new BoxGeometry(inner * 2, 0.03, 0.03);
    rail.translate(x, y, z);
    parts.push(rail);
  }
  return parts;
}

/** 4 moon-ray quads in screen fractions, merged; every vertex at screen x ≥ brightMinScreenX. */
function moonRaysGeometry(art: Art): BufferGeometry {
  const SEGMENTS = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const minX = art.brightMinScreenX;
  const count = Math.min(art.moonRayCount, art.moonRayBaseX.length, art.moonRayBaseHalfWidth.length);
  for (let r = 0; r < count; r += 1) {
    const baseX = art.moonRayBaseX[r] ?? art.moonScreen.x;
    const baseHw = art.moonRayBaseHalfWidth[r] ?? 0.05;
    const seed = (r + 1) / (count + 1);
    const first = positions.length / 3;
    for (let s = 0; s <= SEGMENTS; s += 1) {
      const v = s / SEGMENTS;
      const cx = art.moonScreen.x + (baseX - art.moonScreen.x) * v;
      const cy = art.moonScreen.y + (art.moonRayBaseY - art.moonScreen.y) * v;
      const hw = art.moonRayApexHalfWidth + (baseHw - art.moonRayApexHalfWidth) * v;
      positions.push(Math.max(minX, cx - hw), cy, seed, Math.max(minX, cx + hw), cy, seed);
      uvs.push(0, v, 1, v);
    }
    for (let s = 0; s < SEGMENTS; s += 1) {
      const a = first + s * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  g.setIndex(indices);
  return g;
}

export function buildGraveyardScene(layout: Layout, art: Art): GraveyardScene {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const track = <G extends BufferGeometry>(g: G): G => {
    geometries.push(g);
    return g;
  };
  const trackMat = <M extends Material>(m: M): M => {
    materials.push(m);
    return m;
  };
  /** Merges parts into one geometry and disposes the parts. */
  const merged = (parts: BufferGeometry[]): BufferGeometry => {
    const g = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!g) throw new Error("landing-hero-3d: geometry merge failed");
    return track(g);
  };

  // ── Palette (linear) and derived colours ────────────────────────────────
  const night = new Color(PALETTE.night);
  const nightDeep = new Color(PALETTE.nightDeep);
  const bone = new Color(PALETTE.bone);
  const spectral = new Color(PALETTE.spectral);
  const ember = new Color(PALETTE.ember);
  const moonlight = new Color(PALETTE.moonlight);
  // Night-violet push (checkpoint 1): Palette hues only, scaled/mixed by ART weights.
  const fogColor = night.clone().multiplyScalar(art.fogNightGain).lerp(moonlight, art.fogMoonMix);
  const skyZenith = nightDeep.clone().lerp(night, art.skyZenithNightMix);
  const skyHorizon = night.clone().multiplyScalar(art.skyHorizonGain).lerp(moonlight, art.fogMoonMix);

  const scene = new Scene();
  scene.fog = new FogExp2(fogColor.getHex(), art.fogDensity);

  const camera = new PerspectiveCamera(art.vFovDeg, 16 / 9, 0.1, art.cameraFar);
  camera.position.set(art.camera.x, art.camera.y, art.camera.z);
  camera.rotation.set(art.camera.pitchDeg * DEG, 0, 0);
  camera.updateMatrixWorld();

  const moonDir = new Vector3(0, 0.3, -1).normalize();
  const drift = new Vector2(0, 0);

  // ── Sky (-1) ────────────────────────────────────────────────────────────
  const skyMat = trackMat(
    new ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: BackSide,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uZenith: { value: skyZenith },
        uHorizon: { value: skyHorizon },
        uCloudDark: { value: night.clone() },
        uCloudLit: { value: night.clone().lerp(moonlight, art.cloudMoonMix) },
        uMoonlight: { value: moonlight.clone() },
        uMoonDir: { value: moonDir },
        uMoonR: { value: art.moonRadiusDeg * DEG },
        uHaloR: { value: art.moonHaloRadiusDeg * DEG },
        uHaloStrength: { value: art.moonHaloStrength },
        uCloudCover: { value: art.cloudCover },
        uDrift: { value: drift },
      },
    }),
  );
  const sky = new Mesh(track(new SphereGeometry(art.skyRadius, 32, 16)), skyMat);
  sky.position.copy(camera.position);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  // ── Moon rays (1) ───────────────────────────────────────────────────────
  const raysMat = trackMat(
    new ShaderMaterial({
      vertexShader: RAYS_VERTEX,
      fragmentShader: RAYS_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uMoonlight: { value: moonlight.clone() },
        uMaxAlpha: { value: art.moonRayMaxAlpha },
        uDriftScalar: { value: 0 },
      },
    }),
  );
  const rays = new Mesh(track(moonRaysGeometry(art)), raysMat);
  rays.renderOrder = 1;
  rays.frustumCulled = false;
  scene.add(rays);

  // ── Fog planes: far (2) and near (5) ────────────────────────────────────
  const tanHalf = Math.tan((art.vFovDeg * DEG) / 2);
  const fogTint = fogColor.clone().lerp(moonlight, art.fogPlaneMoonMix);
  const fogPlaneUniforms: { uDrift: { value: Vector2 } }[] = [];
  // Wail ring uniforms shared by every fog plane (same {value} objects).
  const fogRing = {
    uSpectral: { value: spectral.clone() },
    uRingCenter: { value: new Vector2(0, 0) },
    uRingRadius: { value: 0 },
    uRingStrength: { value: 0 },
    uRingWidth: { value: art.ringWidth as number },
    uRingTintMax: { value: art.ringTintMax as number },
    uRingNoiseOffset: { value: art.ringFogNoiseOffset as number },
    uRingDensityBoost: { value: art.ringFogDensityBoost as number },
    uRingGlowShare: { value: art.ringFogGlowShare as number },
    uMinScreenX: { value: art.brightMinScreenX as number },
  };
  const addFogPlane = (depth: number, order: number, index: number): void => {
    const width = 2 * depth * tanHalf * art.maxAspect * 1.25;
    const height = art.fogPlaneYMax - art.fogPlaneYMin;
    const uniforms = {
      ...fogRing,
      uTint: { value: fogTint.clone() },
      uMaxAlpha: { value: art.fogLayerMaxAlpha },
      uNoiseScale: { value: art.fogPlaneNoiseScale },
      uFalloff: { value: art.fogPlaneFalloff },
      uNearFade: { value: art.fogNearFade },
      uSeedOffset: { value: new Vector2(index * 13.7, index * 5.3) },
      uDrift: { value: new Vector2(0, 0) },
    };
    fogPlaneUniforms.push(uniforms);
    const mat = trackMat(
      new ShaderMaterial({
        vertexShader: FOG_PLANE_VERTEX,
        fragmentShader: FOG_PLANE_FRAGMENT,
        transparent: true,
        // The fragment shader writes premultiplied colour (ring glow as light).
        premultipliedAlpha: true,
        depthWrite: false,
        uniforms,
      }),
    );
    const plane = new Mesh(track(new PlaneGeometry(width, height)), mat);
    plane.position.set(art.camera.x, (art.fogPlaneYMin + art.fogPlaneYMax) / 2, art.camera.z - depth);
    plane.rotation.x = art.camera.pitchDeg * DEG; // faces the camera
    plane.renderOrder = order;
    scene.add(plane);
  };
  art.fogFarDepths.forEach((d, i) => addFogPlane(d, 2, i));
  art.fogNearDepths.forEach((d, i) => addFogPlane(d, 5, i + art.fogFarDepths.length));

  // ── Ground (0) ──────────────────────────────────────────────────────────
  const groundUniforms = {
    uDark: { value: nightDeep.clone() },
    uLight: { value: night.clone().lerp(moonlight, art.groundMoonMix) },
    uFogColor: { value: fogColor.clone() },
    uFogDensity: { value: art.fogDensity },
    // Wail ring across the ground: the same {value} objects as the fog planes.
    uSpectral: fogRing.uSpectral,
    uRingCenter: fogRing.uRingCenter,
    uRingRadius: fogRing.uRingRadius,
    uRingStrength: fogRing.uRingStrength,
    uRingWidth: fogRing.uRingWidth,
    uRingTintMax: { value: art.ringTintMax * art.ringGroundShare },
    uMinScreenX: fogRing.uMinScreenX,
  };
  const groundMat = trackMat(
    new ShaderMaterial({ vertexShader: GROUND_VERTEX, fragmentShader: GROUND_FRAGMENT, uniforms: groundUniforms }),
  );
  const groundGeo = track(new PlaneGeometry(art.groundSize, art.groundSize));
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new Mesh(groundGeo, groundMat);
  ground.position.set(0, 0, art.camera.z - art.groundSize / 2 + 10);
  scene.add(ground);

  // ── Stones (0): graves (one InstancedMesh) and the hero tombstone share the shading ─
  const stoneGeo = track(tombstoneGeometry());
  const stoneMaterial = (boneMix: number): ShaderMaterial =>
    trackMat(
      new ShaderMaterial({
        vertexShader: STONE_VERTEX,
        fragmentShader: STONE_FRAGMENT,
        uniforms: {
          uStone: { value: night.clone().lerp(bone, boneMix) },
          uMoonlight: { value: moonlight.clone() },
          uFogColor: { value: fogColor.clone() },
          uFogDensity: { value: art.fogDensity },
          uBaseShade: { value: art.stoneBaseShade },
          uTopShade: { value: art.stoneTopShade },
          uContactH: { value: art.stoneContactHeight },
          uContactDark: { value: art.stoneContactDark },
          uEdgeHighlight: { value: art.stoneEdgeHighlight },
          uGrain: { value: art.stoneGrain },
          uDimX: { value: art.stoneDimScreenX },
          uLeftDim: { value: art.stoneLeftDim },
          uEmissive: { value: ember.clone() },
          uEmissiveStrength: { value: 0 },
          uFogCut: { value: 0 },
        },
      }),
    );
  const graveMat = stoneMaterial(art.graveBoneMix);
  const graves = new InstancedMesh(stoneGeo, graveMat, Math.max(1, layout.graves.length));
  graves.count = layout.graves.length;
  {
    const m = new Matrix4();
    const pos = new Vector3();
    const rot = new Quaternion();
    const scl = new Vector3();
    const e = new Euler();
    layout.graves.forEach((g, i) => {
      const widthScale = 0.8 + 0.5 * ((g.height - art.graveHeight.min) / (art.graveHeight.max - art.graveHeight.min));
      pos.set(g.x, -0.04, g.z);
      e.set(g.tiltRad * 0.5, g.yawRad, g.tiltRad);
      rot.setFromEuler(e);
      scl.set(widthScale, g.height, widthScale);
      graves.setMatrixAt(i, m.compose(pos, rot, scl));
    });
    graves.instanceMatrix.needsUpdate = true;
  }
  graves.frustumCulled = false;
  scene.add(graves);

  // ── Hero tombstone (0): same shading (same program), slightly brighter; the
  // signature moment drives uEmissive / uEmissiveStrength and its height. ──
  const heroMat = stoneMaterial(art.heroStoneBoneMix);
  const heroEmissive = heroMat.uniforms.uEmissive as { value: Color };
  const heroEmissiveStrength = heroMat.uniforms.uEmissiveStrength as { value: number };
  const heroFogCut = heroMat.uniforms.uFogCut as { value: number };
  const heroTombstone = new Mesh(stoneGeo, heroMat);
  const heroBaseY = -0.03;
  heroTombstone.position.set(layout.heroTombstone.x, heroBaseY, layout.heroTombstone.z);
  heroTombstone.scale.set(1.1, art.heroTombstoneHeight, 1.1);
  heroTombstone.rotation.y = Math.atan2(art.camera.x - layout.heroTombstone.x, art.camera.z - layout.heroTombstone.z);
  scene.add(heroTombstone);

  // ── Silhouettes (0): trees, fence, gate, the Banshee's rise ─────────────
  const silhouetteMat = trackMat(new MeshBasicMaterial({ color: nightDeep.clone(), dithering: true }));
  patchHeightFog(silhouetteMat);
  const treeParts = layout.trees.flatMap((t, i) => treeGeometry(t.x, t.z, t.height, art.seed * 31 + i * 7919));
  if (treeParts.length > 0) scene.add(new Mesh(merged(treeParts), silhouetteMat));
  scene.add(new Mesh(merged(fenceGeometry(layout, art)), silhouetteMat));
  scene.add(new Mesh(merged(gateGeometry(layout, art)), silhouetteMat));

  const riseMat = trackMat(new MeshBasicMaterial({ color: nightDeep.clone().lerp(night, 0.5), dithering: true }));
  patchHeightFog(riseMat);
  const riseGeo = track(new SphereGeometry(1, 16, 4, 0, Math.PI * 2, 0, Math.PI / 2));
  const rise = new Mesh(riseGeo, riseMat);
  rise.scale.set(art.rise.radius, art.rise.height, art.rise.radius);
  scene.add(rise);

  // ── Candle glow (3) ─────────────────────────────────────────────────────
  const glowGeo = track(new PlaneGeometry(1, 1));
  const candleMat = trackMat(
    new ShaderMaterial({
      vertexShader: GLOW_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uColor: { value: ember.clone().lerp(moonlight, 0.35) },
        uCoreColor: { value: moonlight.clone() },
        uIntensity: { value: art.candleStrength },
        uCore: { value: 1 },
        uStretch: { value: new Vector2(art.candle.stretch.x, art.candle.stretch.y) },
        uFalloff: { value: art.candleGlowFalloff as number },
      },
    }),
  );
  const candle = new Mesh(glowGeo, candleMat);
  // On top of the gate's right post, a little in front of its centre.
  const candlePos = new Vector3(
    layout.gate.x + art.gate.width / 2,
    gateCapTop(art) + art.candle.aboveCap,
    layout.gate.z + 0.15,
  );
  candle.position.copy(candlePos);
  candle.scale.setScalar(art.candle.size);
  candle.rotation.y = Math.atan2(art.camera.x - candlePos.x, art.camera.z - candlePos.z);
  candle.renderOrder = 3;
  scene.add(candle);

  // ── Resurrection glow (3): soft spectral sprite just behind the hero tombstone ─
  const heroGlowUniforms = {
    uColor: { value: spectral.clone() },
    uCoreColor: { value: spectral.clone() },
    uIntensity: { value: 0 },
    uCore: { value: 0 },
    uStretch: { value: new Vector2(1, 0.9) },
    uFalloff: { value: art.heroGlowFalloff as number },
  };
  const heroGlow = new Mesh(
    glowGeo,
    trackMat(
      new ShaderMaterial({
        vertexShader: GLOW_VERTEX,
        fragmentShader: GLOW_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: heroGlowUniforms,
      }),
    ),
  );
  // Behind the stone along the camera ray, centred on its face.
  const heroGlowYaw = heroTombstone.rotation.y;
  const heroGlowBaseY = heroBaseY + art.heroTombstoneHeight * 0.6;
  const heroGlowX = layout.heroTombstone.x - Math.sin(heroGlowYaw) * art.heroGlowBehind;
  const heroGlowZ = layout.heroTombstone.z - Math.cos(heroGlowYaw) * art.heroGlowBehind;
  heroGlow.position.set(heroGlowX, heroGlowBaseY, heroGlowZ);
  heroGlow.rotation.y = heroGlowYaw;
  heroGlow.scale.setScalar(art.heroGlowSize);
  heroGlow.renderOrder = 3;
  heroGlow.frustumCulled = false;
  // Same program as the candle; visible at build for compileAsync, hidden while idle by update().
  heroGlow.visible = true;
  scene.add(heroGlow);

  // ── Banshee (4) and eye glow (4) ────────────────────────────────────────
  const bansheeH = art.bansheeHeightFrac * 2 * tanHalf * art.bansheeDepth;
  const bansheeW = bansheeH * art.bansheeQuadAspect;
  const bansheeGeo = track(new PlaneGeometry(bansheeW, bansheeH));
  bansheeGeo.translate(art.bansheeQuadCenterX * bansheeH, bansheeH / 2, 0);
  const moonDir2D = new Vector2(0.35, 0.94).normalize();
  const bansheeUniforms = {
    uFill: { value: nightDeep.clone() },
    uMoonlight: { value: moonlight.clone() },
    uSpectral: { value: spectral.clone() },
    uMoonDir2D: { value: moonDir2D },
    uQuadAspect: { value: art.bansheeQuadAspect },
    uQuadCenterX: { value: art.bansheeQuadCenterX },
    uRimPx: { value: art.rimWidthPx },
    uEdgePx: { value: art.edgeSoftPx },
    uRimStrength: { value: art.bansheeRimStrength },
    uWarpTop: { value: art.warpTop },
    uWarpHem: { value: art.warpHem },
    uHemFrac: { value: art.hemDissolveFrac },
    uEye: { value: art.eyeIdle as number },
    uWarpOffset: { value: new Vector2(0, 0) },
    uHoodShift: { value: 0 },
  };
  const bansheeMat = trackMat(
    new ShaderMaterial({
      vertexShader: BANSHEE_VERTEX,
      fragmentShader: BANSHEE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: bansheeUniforms,
    }),
  );
  const banshee = new Mesh(bansheeGeo, bansheeMat);
  banshee.renderOrder = 4;
  banshee.frustumCulled = false;
  scene.add(banshee);

  const eyeUniforms = {
    uColor: { value: spectral.clone() },
    uCoreColor: { value: spectral.clone() },
    uIntensity: { value: (art.eyeIdle * art.eyeGlowStrength) as number },
    uCore: { value: 0 },
    uStretch: { value: new Vector2(1, 1) },
    uFalloff: { value: art.eyeGlowFalloff as number },
  };
  const eyeMat = trackMat(
    new ShaderMaterial({
      vertexShader: GLOW_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: eyeUniforms,
    }),
  );
  const eyeGlow = new Mesh(glowGeo, eyeMat);
  eyeGlow.scale.set(art.eyeGlowSize.w, art.eyeGlowSize.h, 1);
  // Eye glow centred on the slits (figure x 0 is at quad-local x 0).
  eyeGlow.position.set(0, bansheeH * 0.808, 0.02);
  eyeGlow.renderOrder = 4;
  eyeGlow.frustumCulled = false;
  banshee.add(eyeGlow);

  // ── Motes (6): hem motes follow the Banshee; event motes sit on the hero tombstone ─
  /** Point geometry with seeded aSeed / aRand attributes; positions come from the vertex shader. */
  const moteGeometry = (count: number, seed: number): BufferGeometry => {
    const rng = mulberry32(seed);
    const seeds = new Float32Array(count);
    const rand = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      seeds[i] = rng();
      rand[i * 3] = rng();
      rand[i * 3 + 1] = rng();
      rand[i * 3 + 2] = rng();
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("aSeed", new BufferAttribute(seeds, 1));
    g.setAttribute("aRand", new BufferAttribute(rand, 3));
    return track(g);
  };
  const moteCommonUniforms = (cycles: number, jitter: number) => ({
    uPhase: { value: 0 },
    uCycles: { value: cycles },
    uCycleJitter: { value: jitter },
    uPixelRatio: { value: 1 },
    uSizePx: { value: new Vector2(art.moteSizePx.min, art.moteSizePx.max) },
    uMinScreenX: { value: art.brightMinScreenX },
    uScreenFade: { value: art.moteScreenFade },
  });

  const hemMoteUniforms = {
    ...moteCommonUniforms(art.moteCyclesPerLoop, art.moteCycleJitter),
    uSizePx: { value: new Vector2(art.hemMoteSizePx.min, art.hemMoteSizePx.max) },
    uHeight: { value: bansheeH },
    uSpawnY: { value: new Vector2(art.hemMoteSpawnY.min, art.hemMoteSpawnY.max) },
    uRise: { value: new Vector2(art.moteRise.min, art.moteRise.max) },
    uSpread: { value: art.moteSpread },
    uDepthSpread: { value: art.moteDepthSpread },
    uAlpha: { value: art.moteAlpha },
    uColorA: { value: moonlight.clone() },
    uColorB: { value: spectral.clone() },
    uTintMax: { value: art.moteSpectralMax },
  };
  const hemMotes = new Points(
    moteGeometry(art.moteCount, art.seed * 17 + 1),
    trackMat(
      new ShaderMaterial({
        vertexShader: HEM_MOTES_VERTEX,
        fragmentShader: MOTES_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: hemMoteUniforms,
      }),
    ),
  );
  hemMotes.renderOrder = 6;
  hemMotes.frustumCulled = false;
  hemMotes.position.z = 0.03; // just in front of the quad
  banshee.add(hemMotes);

  const eventMoteUniforms = {
    ...moteCommonUniforms(art.eventMoteCyclesPerLoop, art.eventMoteCycleJitter),
    uStoneHeight: { value: art.heroTombstoneHeight as number },
    uRise: { value: new Vector2(art.eventMoteRise.min, art.eventMoteRise.max) },
    uSpread: { value: art.eventMoteSpread },
    uFlare: { value: 0 },
    uResurrect: { value: 0 },
    uAlpha: { value: art.eventMoteAlpha },
    uRingCenter: { value: new Vector2(0, 0) },
    uRingRadius: { value: 0 },
    uRingStrength: { value: 0 },
    uRingWidth: { value: art.ringWidth },
    uColorA: { value: ember.clone() },
    uColorB: { value: spectral.clone() },
    uTintMax: { value: 1 },
  };
  const eventMotes = new Points(
    moteGeometry(art.eventMoteCount, art.seed * 23 + 2),
    trackMat(
      new ShaderMaterial({
        vertexShader: EVENT_MOTES_VERTEX,
        fragmentShader: MOTES_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: eventMoteUniforms,
      }),
    ),
  );
  const eventMotesBaseY = heroTombstone.position.y;
  eventMotes.position.set(layout.heroTombstone.x, eventMotesBaseY, layout.heroTombstone.z);
  eventMotes.renderOrder = 6;
  eventMotes.frustumCulled = false;
  // Visible at build so compileAsync compiles its program up front (no compile
  // during the signature moment); update() hides it while idle.
  eventMotes.visible = true;
  scene.add(eventMotes);

  // ── Resize: re-anchor the Banshee, her rise and the moon ────────────────
  const ndc = new Vector3();
  const screenA = new Vector3();
  // Banshee rest height from the last resize, and the last hover bob, so a
  // resize mid-loop keeps her at the current bob offset.
  let bansheeBaseY = 0;
  let lastBob = 0;
  // Camera-facing rest yaw (yaw-only billboard), and the lean toward the hero
  // tombstone: leanDir is -1 when the tombstone is left of her on screen,
  // +1 when right. lastTurn keeps a mid-loop resize on the current lean.
  let bansheeRestYaw = 0;
  let leanDir = -1;
  let lastTurn = 0;
  const screenB = new Vector3();
  const applyLean = (turn: number): void => {
    // Roll about the quad's own normal (≈ the view axis), pivot at her base:
    // positive z rotation tips the top to screen left.
    banshee.rotation.set(0, bansheeRestYaw, -leanDir * art.bansheeLeanDeg * DEG * turn);
    bansheeUniforms.uHoodShift.value = leanDir * art.bansheeHoodShift * turn;
  };
  // Candle: rest position and the unit xz direction away from the Banshee
  // (the ring bows the glow outward along it); distance for the ring.
  const candleOut = new Vector2(1, 0);
  let candleDist = 0;
  const candleIntensity = candleMat.uniforms.uIntensity as { value: number };
  const resize = (aspect: number): void => {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const anchor = bansheeAnchor(aspect);
    bansheeBaseY = anchor.y;
    banshee.position.set(anchor.x, anchor.y + lastBob, anchor.z);
    // Yaw from the camera's rest position, so the sway never skews her facing.
    bansheeRestYaw = Math.atan2(art.camera.x - anchor.x, art.camera.z - anchor.z);
    screenA.set(anchor.x, anchor.y, anchor.z).project(camera);
    screenB.set(layout.heroTombstone.x, art.heroTombstoneHeight, layout.heroTombstone.z).project(camera);
    leanDir = screenB.x < screenA.x ? -1 : 1;
    applyLean(lastTurn);
    rise.position.set(anchor.x, 0, anchor.z);
    eventMoteUniforms.uRingCenter.value.set(anchor.x, anchor.z);
    fogRing.uRingCenter.value.set(anchor.x, anchor.z);
    candleOut.set(candlePos.x - anchor.x, candlePos.z - anchor.z);
    candleDist = candleOut.length();
    if (candleDist > 1e-6) candleOut.divideScalar(candleDist);
    else candleOut.set(-1, 0);

    ndc.set(art.moonScreen.x * 2 - 1, art.moonScreen.y * 2 - 1, 0.5).unproject(camera);
    moonDir.copy(ndc).sub(camera.position).normalize();

    // Moon direction on screen relative to the Banshee's centre, for the rim.
    screenA.set(anchor.x, anchor.y + bansheeH * 0.6, anchor.z).project(camera);
    const dx = (art.moonScreen.x * 2 - 1 - screenA.x) * aspect;
    const dy = art.moonScreen.y * 2 - 1 - screenA.y;
    if (Math.hypot(dx, dy) > 0.04) moonDir2D.set(dx, dy).normalize();
    else moonDir2D.set(0.35, 0.94).normalize();
  };
  resize(16 / 9);

  const update = (frame: HeroFrame): void => {
    const r = art.noiseDriftRadius;
    drift.set(r * Math.cos(frame.driftAngle), r * Math.sin(frame.driftAngle));
    for (const u of fogPlaneUniforms) u.uDrift.value.copy(drift);

    // Camera sway around the rest position (pitch unchanged). The sky sphere
    // follows the camera so the moon and clouds stay at infinity.
    camera.position.set(art.camera.x + frame.sway.x, art.camera.y + frame.sway.y, art.camera.z);
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);

    // Banshee hover bob (metres); the eye glow is her child and follows.
    lastBob = frame.bob;
    banshee.position.y = bansheeBaseY + frame.bob;

    // ── Signature moment: uniforms and transforms only (Requirement 6.6) ──
    // Banshee leans toward the hero tombstone (roll + hood-peak shift) on top of her rest yaw.
    lastTurn = frame.turn;
    applyLean(frame.turn);

    // Hero tombstone: ember flare, then ember → full spectral, out of the fog, and the rise.
    heroEmissive.value.copy(ember).lerp(spectral, frame.resurrect);
    heroEmissiveStrength.value =
      art.heroFlareStrength * frame.flare * (1 - frame.resurrect) + art.heroSpectralStrength * frame.resurrect;
    heroFogCut.value = art.heroResurrectFogCut * frame.resurrect;
    heroTombstone.position.y = heroBaseY + frame.rise;
    heroGlow.position.y = heroGlowBaseY + frame.rise;
    heroGlowUniforms.uIntensity.value = art.heroGlowStrength * frame.resurrect;
    heroGlow.visible = frame.resurrect > 0;

    // Wail ring through the fog planes (shared uniforms).
    fogRing.uRingRadius.value = frame.ringRadius;
    fogRing.uRingStrength.value = frame.ringStrength;

    // Candle glow bows outward from the Banshee as the ring passes it.
    const rd = (candleDist - frame.ringRadius) / art.ringWidth;
    const candleRing = frame.ringStrength * Math.exp(-rd * rd);
    const bow = art.candleBow * candleRing;
    candle.position.set(candlePos.x + candleOut.x * bow, candlePos.y, candlePos.z + candleOut.y * bow);
    candle.scale.setScalar(art.candle.size * (1 + art.candleRingScale * candleRing));
    candleIntensity.value = art.candleStrength * (1 + art.candleRingIntensity * candleRing);

    // Eye surge: slits from `eye`; the glow sprite also scales (×eyeGlowPeakScale) and gains at the peak.
    bansheeUniforms.uEye.value = frame.eye;
    const surge = (frame.eye - art.eyeIdle) / (art.eyePeak - art.eyeIdle);
    const eyeScale = 1 + (art.eyeGlowPeakScale - 1) * surge;
    eyeGlow.scale.set(art.eyeGlowSize.w * eyeScale, art.eyeGlowSize.h * eyeScale, 1);
    eyeUniforms.uIntensity.value = frame.eye * art.eyeGlowStrength * (1 + (art.eyeGlowPeakGain - 1) * surge);

    // Motes: phase from u only; event motes follow the tombstone's rise.
    hemMoteUniforms.uPhase.value = frame.u;
    eventMoteUniforms.uPhase.value = frame.u;
    eventMoteUniforms.uFlare.value = frame.flare;
    eventMoteUniforms.uResurrect.value = frame.resurrect;
    eventMoteUniforms.uRingRadius.value = frame.ringRadius;
    eventMoteUniforms.uRingStrength.value = frame.ringStrength;
    eventMotes.position.y = eventMotesBaseY + frame.rise;
    eventMotes.visible = frame.flare > 0 || frame.resurrect > 0;
  };

  const setPixelRatio = (pixelRatio: number): void => {
    hemMoteUniforms.uPixelRatio.value = pixelRatio;
    eventMoteUniforms.uPixelRatio.value = pixelRatio;
  };

  let disposed = false;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    graves.dispose();
    scene.clear();
  };

  return { scene, camera, update, resize, setPixelRatio, dispose };
}
