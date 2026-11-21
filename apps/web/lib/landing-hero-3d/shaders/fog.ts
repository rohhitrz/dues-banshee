/**
 * Fog for the landing hero (landing-hero-3d, Requirement 5.4): exp2 fog
 * patched into height fog (thicker near the ground), and the fbm fog planes.
 */
import type { Material } from "three";
import { ART } from "../art";
import { COMMON_GLSL, glslFloat } from "./common";
import { NOISE_GLSL } from "./noise";

/**
 * Height-fog factor shared by the patched Basic materials and the custom
 * ShaderMaterials. exp2 by view depth, times a height factor that is 1 at the
 * ground and falls to ART.fogHeightMin with height.
 */
export const HEIGHT_FOG_GLSL = /* glsl */ `
float heightFogFactor(float depth, float worldY, float density) {
  float f = 1.0 - exp(-density * density * depth * depth);
  float h = mix(${glslFloat(ART.fogHeightMin)}, 1.0, exp(-max(worldY, 0.0) * ${glslFloat(ART.fogHeightFalloff)}));
  return clamp(f * h, 0.0, 1.0);
}
`;

const HEIGHT_FOG_CACHE_KEY = "landing-hero-3d-height-fog";

/**
 * Turns a built-in material's exp2 fog (scene.fog = FogExp2) into height fog.
 * All patched materials share one cache key, so they share programs where
 * their other parameters match.
 */
export function patchHeightFog(material: Material): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vHFWorldY;")
      .replace(
        "#include <fog_vertex>",
        [
          "#include <fog_vertex>",
          "{",
          "  vec4 hfWorld = vec4(transformed, 1.0);",
          "  #ifdef USE_INSTANCING",
          "  hfWorld = instanceMatrix * hfWorld;",
          "  #endif",
          "  vHFWorldY = (modelMatrix * hfWorld).y;",
          "}",
        ].join("\n"),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vHFWorldY;\n${HEIGHT_FOG_GLSL}`)
      .replace(
        "#include <fog_fragment>",
        [
          "#ifdef USE_FOG",
          "  #ifdef FOG_EXP2",
          "  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, heightFogFactor(vFogDepth, vHFWorldY, fogDensity));",
          "  #endif",
          "#endif",
        ].join("\n"),
      );
  };
  material.customProgramCacheKey = () => HEIGHT_FOG_CACHE_KEY;
}

/**
 * Camera-facing fbm fog plane (3 octaves). Alpha ≤ uMaxAlpha, faded at the UV
 * edges, near the camera, and in from the ground (no seam where the plane
 * meets the ground).
 */
export const FOG_PLANE_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
varying float vViewDepth;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mv = viewMatrix * world;
  vViewDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

export const FOG_PLANE_FRAGMENT = /* glsl */ `
uniform vec3 uTint;
uniform float uMaxAlpha;
uniform float uNoiseScale;
uniform float uFalloff;
uniform float uNearFade;
uniform vec2 uSeedOffset;
uniform vec2 uDrift;
varying vec2 vUv;
varying vec3 vWorld;
varying float vViewDepth;
${COMMON_GLSL}
${NOISE_GLSL}
void main() {
  vec2 p = vec2(vWorld.x, vWorld.y * 2.2) * uNoiseScale + uSeedOffset + uDrift;
  float n = fbm(p, 3);
  float n2 = fbm(p * 0.45 + vec2(3.1, 7.7), 3);
  float density = smoothstep(0.3, 0.8, n * 0.65 + n2 * 0.5);
  float y = vWorld.y;
  float profile = smoothstep(0.0, 0.7, y) * exp(-max(y - 0.7, 0.0) * uFalloff);
  float edge = smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.85, 1.0, vUv.x))
             * smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.8, 1.0, vUv.y));
  float nearFade = smoothstep(uNearFade * 0.5, uNearFade, vViewDepth);
  float a = uMaxAlpha * density * profile * edge * nearFade;
  a = clamp(a + dither255(gl_FragCoord.xy) * step(0.0005, a), 0.0, uMaxAlpha);
  gl_FragColor = vec4(uTint, a);
  #include <colorspace_fragment>
  gl_FragColor.rgb += dither255(gl_FragCoord.xy + 17.0);
}
`;
