import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createLegalServer } from "../src/create-server";

async function connect(): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createLegalServer().connect(serverTransport);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientTransport);
  return client;
}

type CallResult = { isError?: boolean; content: { type: string; text: string }[] };

describe("legal MCP server", () => {
  it("lists exactly invoice_facts, list_rules and check_draft", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(["invoice_facts", "list_rules", "check_draft"]);
    expect(tools.every((tool) => Boolean(tool.description))).toBe(true);
  });

  it("returns isError for a wrong-typed argument and answers the next call", async () => {
    const client = await connect();
    const bad = (await client.callTool({
      name: "invoice_facts",
      arguments: { buyer_name: 42, today_iso: "2026-11-12" },
    })) as CallResult;
    expect(bad.isError).toBe(true);
    const next = (await client.callTool({
      name: "invoice_facts",
      arguments: { buyer_name: "Sharma Traders", today_iso: "2026-11-12" },
    })) as CallResult;
    expect(next.isError).toBeFalsy();
  });

  it("returns isError for an extra key and for a missing key, then keeps answering", async () => {
    const client = await connect();
    const extra = (await client.callTool({
      name: "invoice_facts",
      arguments: { buyer_name: "Sharma Traders", today_iso: "2026-11-12", extra: true },
    })) as CallResult;
    expect(extra.isError).toBe(true);
    const missing = (await client.callTool({
      name: "invoice_facts",
      arguments: { buyer_name: "Sharma Traders" },
    })) as CallResult;
    expect(missing.isError).toBe(true);
    const next = (await client.callTool({
      name: "invoice_facts",
      arguments: { buyer_name: "Sharma Traders", today_iso: "2026-11-12" },
    })) as CallResult;
    expect(next.isError).toBeFalsy();
  });
});
