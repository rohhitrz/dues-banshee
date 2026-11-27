import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { RULE_IDS, RULE_SOURCES } from "@dues-banshee/engine";
import { createLegalServer } from "../src/create-server";
import { RULE_SUMMARIES, listRules } from "../src/rules";

const RULES_MD = fileURLToPath(new URL("../../../.kiro/steering/legal-rules.md", import.meta.url));

/** IDs in the first column of the rule table, in file order. */
function ruleIdsFromTable(): string[] {
  const ids: string[] = [];
  for (const line of readFileSync(RULES_MD, "utf8").split("\n")) {
    const match = /^\| `([A-Z0-9-]+)` \|/.exec(line);
    if (match?.[1] !== undefined) ids.push(match[1]);
  }
  return ids;
}

async function connect(): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createLegalServer().connect(serverTransport);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientTransport);
  return client;
}

type CallResult = { isError?: boolean; content: { type: string; text: string }[] };

describe("list_rules through an MCP client", () => {
  it("returns every Engine rule in RULE_IDS order with its RULE_SOURCES source", async () => {
    const client = await connect();
    const result = (await client.callTool({ name: "list_rules", arguments: {} })) as CallResult;
    expect(result.isError).toBeFalsy();
    const entries = JSON.parse(result.content[0]?.text ?? "") as { id: string; summary: string; source: string }[];
    expect(entries.map((entry) => entry.id)).toEqual([...RULE_IDS]);
    expect(entries.map((entry) => entry.source)).toEqual(RULE_IDS.map((id) => RULE_SOURCES[id]));
    expect(entries.map((entry) => entry.summary)).toEqual(RULE_IDS.map((id) => RULE_SUMMARIES[id]));
    expect(entries).toEqual(listRules());
  });

  it("works with no arguments at all", async () => {
    const client = await connect();
    const result = (await client.callTool({ name: "list_rules" })) as CallResult;
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(result.content[0]?.text ?? "")).toHaveLength(RULE_IDS.length);
  });

  it("returns isError for an extra key and answers the next call", async () => {
    const client = await connect();
    const bad = (await client.callTool({ name: "list_rules", arguments: { extra: true } })) as CallResult;
    expect(bad.isError).toBe(true);
    const next = (await client.callTool({ name: "list_rules", arguments: {} })) as CallResult;
    expect(next.isError).toBeFalsy();
  });
});

describe("RULE_SUMMARIES", () => {
  it("keeps each summary to a single line of at most 200 characters", () => {
    for (const id of RULE_IDS) {
      const summary = RULE_SUMMARIES[id];
      expect(summary.length, id).toBeGreaterThan(0);
      expect(summary, id).not.toMatch(/[\r\n]/);
      expect(summary.length, id).toBeLessThanOrEqual(200);
    }
  });

  it("has exactly the keys of RULE_IDS and of the legal-rules.md table", () => {
    const fromTable = ruleIdsFromTable();
    expect(fromTable.length).toBeGreaterThan(0);
    expect(new Set(fromTable).size).toBe(fromTable.length);
    expect([...Object.keys(RULE_SUMMARIES)].sort()).toEqual([...RULE_IDS].sort());
    expect([...fromTable].sort()).toEqual([...RULE_IDS].sort());
  });
});
