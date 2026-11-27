import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Requirements 5.1, 5.6 and 6.6: the server reaches the database package only through
// `@dues-banshee/db/seed`, never opens a connection, never writes to stdout (it is the MCP channel),
// never uses the network, and `apps/web` never depends on this package.

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, "..");
const REPO_ROOT = resolve(PACKAGE_ROOT, "..", "..");
const SRC_DIR = join(PACKAGE_ROOT, "src");
const WEB_ROOT = join(REPO_ROOT, "apps", "web");

const SKIPPED_DIRS = new Set([
  "node_modules",
  ".next",
  ".turbo",
  ".vercel",
  "dist",
  "build",
  "out",
  "coverage",
  "test",
  "tests",
  "__tests__",
]);
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;

function listFiles(dir: string, accept: (name: string) => boolean): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name)) found.push(...listFiles(full, accept));
    } else if (entry.isFile() && accept(entry.name)) {
      found.push(full);
    }
  }
  return found.sort();
}

function isSourceFile(name: string): boolean {
  return SOURCE_EXTENSIONS.some((ext) => name.endsWith(ext)) && !TEST_FILE.test(name);
}

function display(file: string): string {
  return relative(REPO_ROOT, file).split(sep).join("/");
}

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}

/**
 * Blanks out `//` and block comments with spaces, keeping newlines so line numbers stay correct.
 * String and template literals are left intact (import specifiers live in them) and a comment
 * marker inside a string does not start a comment.
 */
function stripComments(text: string): string {
  let out = "";
  let quote: string | null = null;
  let i = 0;
  while (i < text.length) {
    const c = text.charAt(i);
    const next = text.charAt(i + 1);
    if (quote !== null) {
      out += c;
      if (c === "\\") {
        out += next;
        i += 2;
        continue;
      }
      if (c === quote) quote = null;
      i += 1;
    } else if (c === '"' || c === "'" || c === "`") {
      quote = c;
      out += c;
      i += 1;
    } else if (c === "/" && next === "/") {
      while (i < text.length && text.charAt(i) !== "\n") {
        out += " ";
        i += 1;
      }
    } else if (c === "/" && next === "*") {
      out += "  ";
      i += 2;
      while (i < text.length && !(text.charAt(i) === "*" && text.charAt(i + 1) === "/")) {
        out += text.charAt(i) === "\n" ? "\n" : " ";
        i += 1;
      }
      if (i < text.length) {
        out += "  ";
        i += 2;
      }
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}

/** Static, side-effect, dynamic and `require` import specifiers. */
const IMPORT_SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(["'])([^"'\n]+)\1/g;

/** Why `spec`, imported from `file`, is not allowed; null when it is allowed. */
function importProblem(file: string, spec: string): string | null {
  if (spec.startsWith(".")) {
    const target = resolve(dirname(file), spec);
    const posix = target.split(sep).join("/");
    if (posix.includes("/apps/web")) return "apps/web import";
    if (target !== SRC_DIR && !target.startsWith(SRC_DIR + sep)) return "relative import leaves src";
    return null;
  }
  if (spec.includes("apps/web")) return "apps/web import";
  if (
    spec === "@dues-banshee/engine" ||
    spec === "@dues-banshee/db/seed" ||
    spec === "zod" ||
    spec.startsWith("node:") ||
    spec.startsWith("@modelcontextprotocol/sdk/")
  ) {
    return null;
  }
  if (/^@dues-banshee\/db(?:\/|$)/.test(spec)) return "@dues-banshee/db import (only @dues-banshee/db/seed is allowed)";
  if (/^@dues-banshee\/agent(?:\/|$)/.test(spec)) return "@dues-banshee/agent import";
  if (/^@dues-banshee\/voice(?:\/|$)/.test(spec)) return "@dues-banshee/voice import";
  return "import is not on the allow list";
}

const FORBIDDEN_TOKENS: ReadonlyArray<{ pattern: RegExp; name: string }> = [
  { pattern: /\bcreateDb\b/g, name: "createDb" },
  { pattern: /\bfetch\s*\(/g, name: "fetch(" },
  { pattern: /\bconsole\s*\.\s*log\b/g, name: "console.log" },
  { pattern: /\bprocess\s*\.\s*stdout\b/g, name: "process.stdout" },
];

/** `file:line: reason` for every disallowed import and forbidden token outside comments. */
function isolationHits(file: string, text: string): string[] {
  const code = stripComments(text);
  const hits: string[] = [];
  for (const match of code.matchAll(IMPORT_SPECIFIER)) {
    const spec = match[2] ?? "";
    const problem = importProblem(file, spec);
    if (problem !== null) hits.push(`${display(file)}:${lineOf(code, match.index ?? 0)}: ${problem}: ${spec}`);
  }
  for (const { pattern, name } of FORBIDDEN_TOKENS) {
    for (const match of code.matchAll(pattern)) {
      hits.push(`${display(file)}:${lineOf(code, match.index ?? 0)}: forbidden token ${name}`);
    }
  }
  return hits;
}

const LEGAL_MCP_NAME = "@dues-banshee/legal-mcp";

/** `file:line` for every mention of this package, in code, comments or JSON alike. */
function legalMcpMentions(file: string, text: string): string[] {
  const hits: string[] = [];
  text.split("\n").forEach((line, i) => {
    if (line.includes(LEGAL_MCP_NAME)) hits.push(`${display(file)}:${i + 1}: ${line.trim()}`);
  });
  return hits;
}

describe("legal-mcp isolation", () => {
  const srcFiles = listFiles(SRC_DIR, isSourceFile);

  it("scans every non-test file in src", () => {
    const shown = srcFiles.map(display);
    expect(srcFiles.length).toBeGreaterThanOrEqual(6);
    expect(shown).toContain("packages/legal-mcp/src/server.ts");
    expect(shown).toContain("packages/legal-mcp/src/facts.ts");
    expect(shown.filter((f) => f.includes(".test."))).toEqual([]);
  });

  it("imports only the allowed modules and uses no db connection, network or stdout", () => {
    const offenders: string[] = [];
    for (const file of srcFiles) {
      offenders.push(...isolationHits(file, readFileSync(file, "utf8")));
    }
    expect(offenders).toEqual([]);
  });

  it("is not referenced from apps/web sources or its package.json", () => {
    const webFiles = [
      ...listFiles(WEB_ROOT, isSourceFile),
      ...listFiles(WEB_ROOT, (name) => name === "package.json"),
    ];
    const shown = webFiles.map(display);
    expect(shown).toContain("apps/web/package.json");
    expect(shown).toContain("apps/web/auth.ts");
    expect(shown.filter((f) => f.includes("/node_modules/") || f.includes("/.next/"))).toEqual([]);
    const offenders: string[] = [];
    for (const file of webFiles) {
      offenders.push(...legalMcpMentions(file, readFileSync(file, "utf8")));
    }
    expect(offenders).toEqual([]);
  });
});

describe("isolation detectors", () => {
  const sample = join(SRC_DIR, "sample.ts");
  const at = "packages/legal-mcp/src/sample.ts";

  it("flags the forbidden db, agent, voice and apps/web imports", () => {
    const code = [
      `import { createPool } from "@dues-banshee/db";`,
      `import { x } from '@dues-banshee/db/client';`,
      `import { a } from "@dues-banshee/agent";`,
      `import { v } from "@dues-banshee/voice/persona";`,
      `import "../../../apps/web/lib/x";`,
      `const w = await import("apps/web/lib/y");`,
      `const r = require("@dues-banshee/db");`,
    ].join("\n");
    expect(isolationHits(sample, code)).toEqual([
      `${at}:1: @dues-banshee/db import (only @dues-banshee/db/seed is allowed): @dues-banshee/db`,
      `${at}:2: @dues-banshee/db import (only @dues-banshee/db/seed is allowed): @dues-banshee/db/client`,
      `${at}:3: @dues-banshee/agent import: @dues-banshee/agent`,
      `${at}:4: @dues-banshee/voice import: @dues-banshee/voice/persona`,
      `${at}:5: apps/web import: ../../../apps/web/lib/x`,
      `${at}:6: apps/web import: apps/web/lib/y`,
      `${at}:7: @dues-banshee/db import (only @dues-banshee/db/seed is allowed): @dues-banshee/db`,
    ]);
  });

  it("flags imports that are off the allow list or leave src", () => {
    const code = [
      `import { readFile } from "fs";`,
      `import { z } from "zod/v4";`,
      `import { e } from "@dues-banshee/engine/src/x";`,
      `import { s } from "../test/setup";`,
    ].join("\n");
    expect(isolationHits(sample, code)).toEqual([
      `${at}:1: import is not on the allow list: fs`,
      `${at}:2: import is not on the allow list: zod/v4`,
      `${at}:3: import is not on the allow list: @dues-banshee/engine/src/x`,
      `${at}:4: relative import leaves src: ../test/setup`,
    ]);
  });

  it("flags createDb, fetch(, console.log and process.stdout", () => {
    const code = [
      `const db = createDb(url);`,
      `await fetch("https://example.com");`,
      `await globalThis.fetch ("x");`,
      `console.log("hi");`,
      `process.stdout.write("x");`,
    ].join("\n");
    expect(isolationHits(sample, code)).toEqual([
      `${at}:1: forbidden token createDb`,
      `${at}:2: forbidden token fetch(`,
      `${at}:3: forbidden token fetch(`,
      `${at}:4: forbidden token console.log`,
      `${at}:5: forbidden token process.stdout`,
    ]);
  });

  it("passes the allowed imports", () => {
    const code = [
      `import { RULE_IDS } from "@dues-banshee/engine";`,
      `import { DEMO_BANK_RATE } from "@dues-banshee/db/seed";`,
      `import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";`,
      `import { z } from "zod";`,
      `import { join } from "node:path";`,
      `import { invoiceFacts } from "./facts";`,
      `import type { Facts } from "../src/facts";`,
      `console.error("dues-legal: ready");`,
      `const fetchedAt = 1;`,
      `const prefetch = 2;`,
    ].join("\n");
    expect(isolationHits(sample, code)).toEqual([]);
  });

  it("does not flag the package names or forbidden tokens inside comments", () => {
    const code = [
      `// import { a } from "@dues-banshee/agent"; fetch( createDb console.log process.stdout`,
      `/* import "@dues-banshee/db";`,
      `   import "@dues-banshee/voice";`,
      `   apps/web, fetch(url), createDb() */`,
      `/** Never import @dues-banshee/db; use @dues-banshee/db/seed. */`,
      `import { DEMO_BANK_RATE } from "@dues-banshee/db/seed"; // not "@dues-banshee/db" itself`,
    ].join("\n");
    expect(isolationHits(sample, code)).toEqual([]);
  });

  it("keeps line numbers after comments and still reads code that follows them", () => {
    const code = `/* a\n   b */\n// c\nimport { x } from "@dues-banshee/agent"; // d\nconsole.log(1);`;
    expect(isolationHits(sample, code)).toEqual([
      `${at}:4: @dues-banshee/agent import: @dues-banshee/agent`,
      `${at}:5: forbidden token console.log`,
    ]);
  });

  it("does not treat a comment marker inside a string as a comment", () => {
    const code = `const u = "http://example.com"; import { a } from "@dues-banshee/agent";`;
    expect(isolationHits(sample, code)).toEqual([
      `${at}:1: @dues-banshee/agent import: @dues-banshee/agent`,
    ]);
  });

  it("finds mentions of this package in code, comments and package.json", () => {
    const webFile = join(WEB_ROOT, "sample.ts");
    const json = `{\n  "dependencies": {\n    "@dues-banshee/legal-mcp": "workspace:*"\n  }\n}`;
    expect(legalMcpMentions(join(WEB_ROOT, "package.json"), json)).toEqual([
      `apps/web/package.json:3: "@dues-banshee/legal-mcp": "workspace:*"`,
    ]);
    expect(legalMcpMentions(webFile, `// uses @dues-banshee/legal-mcp\nimport "@dues-banshee/legal-mcp";`)).toEqual([
      "apps/web/sample.ts:1: // uses @dues-banshee/legal-mcp",
      `apps/web/sample.ts:2: import "@dues-banshee/legal-mcp";`,
    ]);
    expect(legalMcpMentions(webFile, `import "@dues-banshee/legal-mcp-x/y";`)).toEqual([
      `apps/web/sample.ts:1: import "@dues-banshee/legal-mcp-x/y";`,
    ]);
    expect(legalMcpMentions(webFile, `import "@dues-banshee/engine";`)).toEqual([]);
  });
});
