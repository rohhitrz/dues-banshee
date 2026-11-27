import type { ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/sdk/client/stdio.js";

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

type ServerEntry = { command: string; args: string[] };

function readServerEntry(): ServerEntry {
  const config = JSON.parse(readFileSync(`${REPO_ROOT}.kiro/settings/mcp.json`, "utf8")) as {
    mcpServers: Record<string, ServerEntry>;
  };
  const entry = config.mcpServers["dues-legal"];
  if (!entry) throw new Error("dues-legal is missing from .kiro/settings/mcp.json");
  return entry;
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * The spawned child. The SDK keeps it private; the test needs it to end stdin
 * on its own, without transport.close() and its SIGTERM fallback after 2 s.
 * This reads the SDK's private `_process` field, which is valid for
 * @modelcontextprotocol/sdk 1.32.2. Recheck it when the SDK is upgraded.
 */
function childOf(transport: StdioClientTransport): ChildProcess {
  const child = (transport as unknown as { _process?: ChildProcess })._process;
  if (!child) throw new Error("the stdio transport has no child process");
  return child;
}
/** Resolves true if the child exits within timeoutMs, false otherwise. */
function exitsWithin(child: ChildProcess, timeoutMs: number): Promise<boolean> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}
async function waitUntilGone(pid: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isAlive(pid)) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return !isAlive(pid);
}

type CallResult = { isError?: boolean; content: { type: string; text: string }[] };

describe("stdio smoke: the command from .kiro/settings/mcp.json", () => {
  let transport: StdioClientTransport | undefined;

  afterEach(async () => {
    await transport?.close();
    transport = undefined;
  });

  it("starts, lists the three tools, answers invoice_facts and exits cleanly (code 0, no signal) within 1500 ms after stdin ends", async () => {
    const { command, args } = readServerEntry();
    const env = getDefaultEnvironment();
    expect(env).not.toHaveProperty("DATABASE_URL");

    transport = new StdioClientTransport({ command, args, cwd: REPO_ROOT, env, stderr: "pipe" });
    const errors: Error[] = [];
    transport.onerror = (error) => {
      errors.push(error);
    };

    const client = new Client({ name: "stdio-smoke", version: "0" });
    await client.connect(transport);

    const pid = transport.pid;
    expect(pid).not.toBeNull();

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(["check_draft", "invoice_facts", "list_rules"]);

    const result = (await client.callTool({
      name: "invoice_facts",
      arguments: { buyer_name: "Sharma Traders", today_iso: "2026-11-12" },
    })) as CallResult;
    expect(result.isError).toBeFalsy();
    const facts = JSON.parse(result.content[0]?.text ?? "") as { interest: { paise: number } | null };
    expect(facts.interest?.paise).toBe(512794);

    // A stray non-JSON line on stdout would be reported through onerror.
    expect(errors).toEqual([]);

    // End only the child's stdin. transport.close() would also send SIGTERM after
    // 2 s, so exiting within 1.5 s shows a clean exit without that fallback. It does
    // not show which code path causes the exit.
    const child = childOf(transport);
    const exited = exitsWithin(child, 1_500);
    child.stdin?.end();
    expect(await exited).toBe(true);
    expect(child.signalCode).toBeNull();
    expect(child.exitCode).toBe(0);
    expect(errors).toEqual([]);
    expect(await waitUntilGone(pid as number, 1_000)).toBe(true);
  });
});
