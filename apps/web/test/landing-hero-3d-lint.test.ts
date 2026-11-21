// Node types are needed for node:fs and fileURLToPath.
/// <reference types="node" />
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Feature: landing-hero-3d, Req 3.1, 4.2, 8.2, 8.3, 8.5, 9.4: source-level isolation of the hero 3D code.
// three.js stays inside lib/landing-hero-3d, the pure modules stay pure, the canvas is reached through a
// dynamic import only, and colours live in art.ts only.

// ---------------------------------------------------------------------------
// Detectors
// ---------------------------------------------------------------------------

/** Removes block and line comments. Good enough for import and colour scans; `://` is left alone. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

/** Specifiers of `from "x"` (import and re-export) and side-effect `import "x"`. */
function staticSpecifiers(source: string): string[] {
  const code = stripComments(source);
  const found: string[] = [];
  for (const m of code.matchAll(/\bfrom\s*["']([^"']+)["']/g)) found.push(m[1]!);
  for (const m of code.matchAll(/^\s*import\s*["']([^"']+)["']/gm)) found.push(m[1]!);
  return found;
}

/** Specifiers of `import("x")`. */
function dynamicSpecifiers(source: string): string[] {
  const found: string[] = [];
  for (const m of stripComments(source).matchAll(/\bimport\s*\(\s*["'`]([^"'`]+)["'`]\s*\)/g)) found.push(m[1]!);
  return found;
}

function allSpecifiers(source: string): string[] {
  return [...staticSpecifiers(source), ...dynamicSpecifiers(source)];
}

const isThree = (spec: string): boolean => spec === "three" || spec.startsWith("three/");

/** True when `source` imports `three` or `three/...`, statically or dynamically. */
function importsThree(source: string): boolean {
  return allSpecifiers(source).some(isThree);
}

const FORBIDDEN_PACKAGES = ["@dues-banshee/engine", "@dues-banshee/db", "@dues-banshee/agent", "@dues-banshee/voice"] as const;

/** Forbidden_Package specifiers imported by `source`. */
function forbiddenImports(source: string): string[] {
  return allSpecifiers(source).filter((spec) =>
    FORBIDDEN_PACKAGES.some((pkg) => spec === pkg || spec.startsWith(`${pkg}/`)),
  );
}

/** Imports of a pure module that are not a sibling in `allowed` (names without extension, `./name` only). */
function impureImports(source: string, allowed: readonly string[]): string[] {
  return allSpecifiers(source).filter((spec) => {
    const m = /^\.\/([\w-]+)$/.exec(spec);
    return !(m && allowed.includes(m[1]!));
  });
}

/** Static imports whose specifier ends in (or is) one of the banned module names. */
function staticImportsOf(source: string, names: readonly string[]): string[] {
  return staticSpecifiers(source).filter((spec) => {
    const parts = spec.split("/");
    return parts.some((part) => names.includes(part.replace(/\.[jt]sx?$/, "")));
  });
}

// Palette hex literals of the hero (ui-theme.md).
const PALETTE_HEX = ["#0C0A14", "#07080B", "#ECE7DB", "#7CE8C0", "#FF8A3D", "#F3EBD3"] as const;

// Colour literals have 3, 4, 6 or 8 digits. A letter or digit right after the match (`#define`, `#fade-in` is
// handled by the CSS rule below) is excluded by the word boundary, and a preceding word character is excluded
// by the look-behind.
const HEX_PATTERN = /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;

/**
 * Hex colour literals in `source`. Comments are ignored. In CSS only declaration values count, so an id
 * selector such as `#fade { ... }` or `#cafe:hover` is not a colour. GLSL directives (`#version`, `#define`,
 * `#include`, `#ifdef`) do not match the pattern.
 */
function findHexLiterals(source: string, extension: ".ts" | ".tsx" | ".css"): string[] {
  const code = stripComments(source);
  const found: string[] = [];
  for (const m of code.matchAll(HEX_PATTERN)) {
    if (extension === ".css") {
      const before = code.slice(0, m.index);
      const ruleStart = Math.max(before.lastIndexOf(";"), before.lastIndexOf("{"), before.lastIndexOf("}"));
      if (!before.slice(ruleStart + 1).includes(":")) continue;
    }
    found.push(m[0]);
  }
  return found;
}

// ---------------------------------------------------------------------------
// File walking
// ---------------------------------------------------------------------------

/** All files under `dir` whose name matches `extension`, recursively. `skip` is checked on each entry path. */
function listFiles(dir: string, extension: RegExp, skip: (full: string) => boolean = () => false): string[] {
  if (!existsSync(dir)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (skip(full)) continue;
    if (statSync(full).isDirectory()) files.push(...listFiles(full, extension, skip));
    else if (extension.test(entry)) files.push(full);
  }
  return files.sort();
}

// apps/web/test -> apps/web
const WEB_ROOT = fileURLToPath(new URL("..", import.meta.url));
const HERO_LIB = join(WEB_ROOT, "lib/landing-hero-3d");
const HERO_COMPONENTS = join(WEB_ROOT, "components/landing");
const HERO_DIRS = [HERO_LIB, HERO_COMPONENTS];

const rel = (file: string): string => relative(WEB_ROOT, file).split(sep).join("/");

/** Excludes node_modules and .next anywhere, and the top-level test and e2e folders. */
function skipWebNoise(full: string): boolean {
  const r = rel(full);
  return /(^|\/)(node_modules|\.next)$/.test(r) || r === "test" || r === "e2e";
}

const read = (file: string): string => readFileSync(file, "utf8");

// ---------------------------------------------------------------------------
// Detector self-tests (one positive and one negative example each)
// ---------------------------------------------------------------------------

describe("three import detector", () => {
  it("detects static, subpath and dynamic imports of three", () => {
    expect(importsThree(`import { Color } from "three";`)).toBe(true);
    expect(importsThree(`import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";`)).toBe(true);
    expect(importsThree(`const t = await import("three");`)).toBe(true);
    expect(importsThree(`const t = await import("three/webgpu");`)).toBe(true);
  });

  it("ignores lookalike packages, comments and plain words", () => {
    expect(importsThree(`import x from "three-stdlib";`)).toBe(false);
    expect(importsThree(`import x from "./three-helpers";`)).toBe(false);
    expect(importsThree(`// import { Color } from "three";\nconst a = 1;`)).toBe(false);
    expect(importsThree("/* import('three') */ const threeCount = 3;")).toBe(false);
  });
});

describe("pure module import detector", () => {
  const ALLOWED = ["gate", "freeze", "timeline", "placement", "art"];

  it("flags three, packages and non-sibling imports", () => {
    expect(impureImports(`import { Color } from "three";`, ALLOWED)).toEqual(["three"]);
    expect(impureImports(`import { x } from "./stage";`, ALLOWED)).toEqual(["./stage"]);
    expect(impureImports(`import { x } from "./shaders/noise";`, ALLOWED)).toEqual(["./shaders/noise"]);
    expect(impureImports(`const m = await import("@/lib/other");`, ALLOWED)).toEqual(["@/lib/other"]);
  });

  it("accepts siblings from the pure set and files with no imports", () => {
    expect(impureImports(`import { ART } from "./art";\nimport type { H } from "./timeline";`, ALLOWED)).toEqual([]);
    expect(impureImports("export const MIN_LIVE_WIDTH = 768;", ALLOWED)).toEqual([]);
  });
});

describe("static import detector for HeroCanvas", () => {
  const BANNED = ["stage", "graveyard-scene", "shaders", "three"];

  it("flags static imports of stage, graveyard-scene, shaders and three", () => {
    expect(staticImportsOf(`import { createStage } from "@/lib/landing-hero-3d/stage";`, BANNED)).toHaveLength(1);
    expect(staticImportsOf(`import type { S } from "@/lib/landing-hero-3d/graveyard-scene";`, BANNED)).toHaveLength(1);
    expect(staticImportsOf(`import { SKY } from "@/lib/landing-hero-3d/shaders/sky";`, BANNED)).toHaveLength(1);
    expect(staticImportsOf(`import * as THREE from "three";`, BANNED)).toHaveLength(1);
  });

  it("allows the gate, freeze and the dynamic import of the stage", () => {
    const ok = [
      `import { shouldRenderLive } from "@/lib/landing-hero-3d/gate";`,
      `import { parseHeroT } from "@/lib/landing-hero-3d/freeze";`,
      `import("@/lib/landing-hero-3d/stage").then(() => {});`,
    ].join("\n");
    expect(staticImportsOf(ok, BANNED)).toEqual([]);
    expect(dynamicSpecifiers(ok)).toEqual(["@/lib/landing-hero-3d/stage"]);
  });
});

describe("forbidden package detector", () => {
  it("detects each Forbidden_Package, including subpaths and dynamic imports", () => {
    expect(forbiddenImports(`import { x } from "@dues-banshee/engine";`)).toEqual(["@dues-banshee/engine"]);
    expect(forbiddenImports(`import { x } from "@dues-banshee/db/schema";`)).toEqual(["@dues-banshee/db/schema"]);
    expect(forbiddenImports(`const a = await import("@dues-banshee/agent");`)).toEqual(["@dues-banshee/agent"]);
    expect(forbiddenImports(`import { x } from "@dues-banshee/voice";`)).toEqual(["@dues-banshee/voice"]);
  });

  it("ignores other packages and comments", () => {
    expect(forbiddenImports(`import { x } from "@dues-banshee/other";\nimport r from "react";`)).toEqual([]);
    expect(forbiddenImports(`// import { x } from "@dues-banshee/engine";`)).toEqual([]);
  });
});

describe("hex colour detector", () => {
  it("finds 3, 4, 6 and 8 digit literals in code and in CSS declarations", () => {
    expect(findHexLiterals(`const a = "#fff"; const b = "#ECE7DB"; const c = "#ff8a3d80"; const d = "#abcd";`, ".ts")).toEqual([
      "#fff",
      "#ECE7DB",
      "#ff8a3d80",
      "#abcd",
    ]);
    expect(findHexLiterals(".a { color: #7ce8c0; background: linear-gradient(#000, #123456); }", ".css")).toEqual([
      "#7ce8c0",
      "#000",
      "#123456",
    ]);
  });

  it("ignores GLSL directives, comment anchors, CSS id selectors and non-colour words", () => {
    const glsl = ["#version 300 es", "#define NOISE 1", "#include <common>", "#ifdef USE_FOG", "#endif", "#else", "#pragma x"].join("\n");
    expect(findHexLiterals(`const SRC = \`${glsl}\`;`, ".ts")).toEqual([]);
    expect(findHexLiterals("// see #123 and #fade in the notes\n/* #abcdef */\nconst a = 1;", ".ts")).toEqual([]);
    expect(findHexLiterals("#fade { opacity: 0; }\n#cafe:hover { opacity: 1; }\n.a > #bad { top: 0; }", ".css")).toEqual([]);
    expect(findHexLiterals(`const id = "item#fff"; const n = "&#fff;"; const x = "#12345";`, ".ts")).toEqual([]);
  });
});

describe("rupee detector", () => {
  const hasRupee = (source: string): boolean => source.includes("₹");
  it("detects the rupee sign and passes text without it", () => {
    expect(hasRupee("const label = '₹4,12,000';")).toBe(true);
    expect(hasRupee("const label = 'Rs 412000';")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Real sources
// ---------------------------------------------------------------------------

describe("three.js is confined to lib/landing-hero-3d", () => {
  const webFiles = listFiles(WEB_ROOT, /\.(?:[cm]?[jt]sx?)$/, skipWebNoise);
  const importers = webFiles.filter((f) => importsThree(read(f))).map(rel);

  it("scans the app, so the check is not vacuous", () => {
    expect(webFiles.map(rel)).toContain("components/landing/HeroCanvas.tsx");
    expect(webFiles.map(rel)).toContain("lib/landing-hero-3d/stage.ts");
    expect(importers).not.toHaveLength(0);
  });

  it("imports three only under lib/landing-hero-3d/", () => {
    const outside = importers.filter((f) => !f.startsWith("lib/landing-hero-3d/"));
    expect(outside, `three imported outside lib/landing-hero-3d/:\n${outside.join("\n")}`).toEqual([]);
  });
});

describe("pure modules stay pure", () => {
  const PURE = ["gate", "freeze", "timeline", "placement", "art"];

  it.each(PURE)("%s.ts imports no three and only its pure siblings", (name) => {
    const file = join(HERO_LIB, `${name}.ts`);
    expect(existsSync(file), `${rel(file)} is missing`).toBe(true);
    const source = read(file);
    expect(importsThree(source)).toBe(false);
    expect(impureImports(source, PURE), `${rel(file)} has impure imports`).toEqual([]);
  });
});

describe("HeroCanvas loads the stage only through a dynamic import", () => {
  const file = join(HERO_COMPONENTS, "HeroCanvas.tsx");
  const source = read(file);

  it("has no static import of stage, graveyard-scene, shaders or three", () => {
    expect(staticImportsOf(source, ["stage", "graveyard-scene", "shaders", "three"])).toEqual([]);
    expect(staticSpecifiers(source).some(isThree)).toBe(false);
  });

  it('contains import("@/lib/landing-hero-3d/stage")', () => {
    expect(dynamicSpecifiers(source)).toContain("@/lib/landing-hero-3d/stage");
  });
});

describe("hero sources hold no Forbidden_Package import and no rupee sign", () => {
  const codeFiles = HERO_DIRS.flatMap((d) => listFiles(d, /\.tsx?$/));
  const allFiles = HERO_DIRS.flatMap((d) => listFiles(d, /\.(?:tsx?|css)$/));

  it("scans lib/landing-hero-3d and components/landing, so the check is not vacuous", () => {
    expect(allFiles.map(rel)).toContain("lib/landing-hero-3d/art.ts");
    expect(allFiles.map(rel)).toContain("components/landing/HeroCanvas.tsx");
  });

  it("imports none of @dues-banshee/engine, db, agent or voice", () => {
    const report = codeFiles.flatMap((f) => forbiddenImports(read(f)).map((spec) => `${rel(f)} imports ${spec}`));
    expect(report, `Forbidden imports:\n${report.join("\n")}`).toEqual([]);
  });

  it("contains no ₹", () => {
    const report = allFiles.filter((f) => read(f).includes("₹")).map(rel);
    expect(report, `₹ found in:\n${report.join("\n")}`).toEqual([]);
  });
});

describe("colour hex literals live in art.ts and are Palette values", () => {
  const files = HERO_DIRS.flatMap((d) => listFiles(d, /\.(?:tsx?|css)$/));
  const extensionOf = (f: string): ".ts" | ".tsx" | ".css" => (f.endsWith(".css") ? ".css" : f.endsWith(".tsx") ? ".tsx" : ".ts");
  const hexByFile = files.map((f) => ({ file: rel(f), hex: findHexLiterals(read(f), extensionOf(f)) }));

  it("has no hex literal outside lib/landing-hero-3d/art.ts", () => {
    const report = hexByFile
      .filter(({ file, hex }) => file !== "lib/landing-hero-3d/art.ts" && hex.length > 0)
      .map(({ file, hex }) => `${file}: ${hex.join(", ")}`);
    expect(report, `Hex literals outside art.ts:\n${report.join("\n")}`).toEqual([]);
  });

  it("has only Palette values in art.ts, and at least the six of them", () => {
    const art = hexByFile.find(({ file }) => file === "lib/landing-hero-3d/art.ts");
    expect(art, "art.ts is missing").toBeDefined();
    const upper = art!.hex.map((h) => h.toUpperCase());
    const strays = upper.filter((h) => !(PALETTE_HEX as readonly string[]).includes(h));
    expect(strays, `Non-Palette hex literals in art.ts: ${strays.join(", ")}`).toEqual([]);
    for (const value of PALETTE_HEX) expect(upper).toContain(value);
  });

  it("flags a non-Palette colour in an art.ts-like source", () => {
    const upper = findHexLiterals(`const A = "#0c0a14"; const B = "#123456";`, ".ts").map((h) => h.toUpperCase());
    expect(upper.filter((h) => !(PALETTE_HEX as readonly string[]).includes(h))).toEqual(["#123456"]);
  });
});
