import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

function readRepoFile(relativePath: string): string {
  return readFileSync(`${REPO_ROOT}${relativePath}`, "utf8");
}

/** Reads the `key: value` lines between the first two `---` lines. No YAML dependency. */
function readFrontmatter(markdown: string): Map<string, string> {
  const lines = markdown.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") throw new Error("frontmatter must start on line 1");
  const end = lines.indexOf("---", 1);
  if (end === -1) throw new Error("frontmatter is not closed");
  const entries = new Map<string, string>();
  for (const line of lines.slice(1, end)) {
    if (line.trim() === "" || line.trimStart().startsWith("#")) continue;
    const match = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line);
    if (!match) continue; // indented continuation lines are not top-level keys
    entries.set(match[1] as string, (match[2] as string).trim());
  }
  return entries;
}

describe("frontmatter line reader", () => {
  it("reads top-level keys and ignores indented lines", () => {
    const parsed = readFrontmatter('---\nname: a\ntools: ["x"]\nhooks:\n  - y\n---\nbody: not a key\n');
    expect([...parsed.keys()]).toEqual(["name", "tools", "hooks"]);
    expect(parsed.get("tools")).toBe('["x"]');
  });

  it("rejects text without a frontmatter block", () => {
    expect(() => readFrontmatter("# no frontmatter\n")).toThrow();
    expect(() => readFrontmatter("---\nname: a\n")).toThrow();
  });
});

describe(".kiro/settings/mcp.json", () => {
  const config = JSON.parse(readRepoFile(".kiro/settings/mcp.json")) as {
    mcpServers?: Record<string, Record<string, unknown>>;
  };

  it("defines only dues-legal", () => {
    expect(Object.keys(config.mcpServers ?? {})).toEqual(["dues-legal"]);
  });
  it("runs the design's repo-relative command and args", () => {
    const server = config.mcpServers?.["dues-legal"];
    expect(server?.command).toBe("packages/legal-mcp/node_modules/.bin/tsx");
    expect(server?.args).toEqual(["packages/legal-mcp/src/server.ts"]);
    expect(String(server?.command).startsWith("/")).toBe(false);
  });

  it("has no env key and no url", () => {
    const server = config.mcpServers?.["dues-legal"] ?? {};
    expect("env" in server).toBe(false);
    expect("url" in server).toBe(false);
  });
});

describe(".kiro/agents/legal-reviewer.md", () => {
  const frontmatter = readFrontmatter(readRepoFile(".kiro/agents/legal-reviewer.md"));

  it("has tools exactly read and @dues-legal", () => {
    const tools = frontmatter.get("tools");
    expect(tools).toBeDefined();
    expect(JSON.parse(tools as string)).toEqual(["read", "@dues-legal"]);
  });

  it("sets includeMcpJson to true", () => {
    expect(frontmatter.get("includeMcpJson")).toBe("true");
  });

  it("has no hooks or mcpServers key", () => {
    expect(frontmatter.has("hooks")).toBe(false);
    expect(frontmatter.has("mcpServers")).toBe(false);
  });
});
