import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createLegalServer } from "../src/create-server";
import { invoiceFacts } from "../src/facts";

const SAMPLE = "Sharma ji, MSMED-16 ke hisaab se ₹5,200 interest hai (MSMED-99).";

async function connect(): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createLegalServer().connect(serverTransport);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientTransport);
  return client;
}

type CallResult = { isError?: boolean; content: { type: string; text: string }[] };

async function check(client: Client, args: Record<string, unknown>): Promise<CallResult> {
  return (await client.callTool({ name: "check_draft", arguments: args })) as CallResult;
}

function json(result: CallResult): {
  rule_ids: { valid: string[]; invalid: string[] };
  amounts: { as_written: string; paise: number | null }[];
  facts?: unknown;
} {
  expect(result.isError).toBeFalsy();
  return JSON.parse(result.content[0]?.text ?? "");
}

describe("check_draft: the Requirement 3.6 example", () => {
  it("splits rule IDs, reads the amount and returns the Sharma facts", async () => {
    const client = await connect();
    const out = json(await check(client, { text: SAMPLE, buyer_name: "Sharma Traders", today_iso: "2026-11-12" }));
    expect(out.rule_ids).toEqual({ valid: ["MSMED-16"], invalid: ["MSMED-99"] });
    expect(out.amounts).toEqual([{ as_written: "₹5,200", paise: 520_000 }]);

    const expected = invoiceFacts("Sharma Traders", "2026-11-12");
    expect(expected.ok).toBe(true);
    if (!expected.ok) return;
    expect(out.facts).toEqual(expected.facts);
    expect(out.facts).toMatchObject({
      buyer_name: "Sharma Traders",
      days_overdue: 26,
      interest: { paise: 512_794, text: "₹5,127.94" },
    });
  });

  it("omits facts when no buyer is given", async () => {
    const client = await connect();
    const out = json(await check(client, { text: SAMPLE }));
    expect(out).not.toHaveProperty("facts");
  });
});

describe("check_draft: amounts", () => {
  it("keeps the unit word and gives paise null for ₹4.12L and ₹1.25 crore", async () => {
    const client = await connect();
    const out = json(await check(client, { text: "Total ₹4.12L, baaki ₹1.25 crore." }));
    expect(out.amounts).toEqual([
      { as_written: "₹4.12L", paise: null },
      { as_written: "₹1.25 crore", paise: null },
    ]);
  });

  it("reads plural unit words and gives paise null", async () => {
    const client = await connect();
    const out = json(await check(client, { text: "Total ₹4.12 lakhs, baaki ₹2 crores." }));
    expect(out.amounts).toEqual([
      { as_written: "₹4.12 lakhs", paise: null },
      { as_written: "₹2 crores", paise: null },
    ]);
  });
  it("captures an amount with a space after ₹", async () => {
    const client = await connect();
    const out = json(await check(client, { text: "Interest ₹ 5,200 hai." }));
    expect(out.amounts).toEqual([{ as_written: "₹ 5,200", paise: null }]);
  });
  it("leaves a trailing comma out of the token", async () => {
    const client = await connect();
    const out = json(await check(client, { text: "Please pay ₹5,200, due today." }));
    expect(out.amounts).toEqual([{ as_written: "₹5,200", paise: 520_000 }]);
  });

  it("does not take a word after the amount as a unit", async () => {
    const client = await connect();
    const out = json(await check(client, { text: "₹5,200 Last date hai, ₹100 kal." }));
    expect(out.amounts).toEqual([
      { as_written: "₹5,200", paise: 520_000 },
      { as_written: "₹100", paise: 10_000 },
    ]);
  });
});

describe("check_draft: rule IDs", () => {
  it("finds no token in AUDIT-2", async () => {
    const client = await connect();
    const out = json(await check(client, { text: "See AUDIT-2 and SUBIT-43BH." }));
    expect(out.rule_ids).toEqual({ valid: [], invalid: [] });
  });

  it("lists a repeated rule token once, in order of first appearance", async () => {
    const client = await connect();
    const out = json(await check(client, { text: "IT-43BH, MSMED-16, IT-43BH, MSMED-1, MSMED-16, MSMED-1." }));
    expect(out.rule_ids).toEqual({ valid: ["IT-43BH", "MSMED-16"], invalid: ["MSMED-1"] });
  });
});

describe("check_draft: errors", () => {
  it("rejects buyer_name without today_iso, then answers the next call", async () => {
    const client = await connect();
    const bad = await check(client, { text: SAMPLE, buyer_name: "Sharma Traders" });
    expect(bad.isError).toBe(true);
    expect(bad.content[0]?.text).toBe("buyer_name and today_iso must be given together");
    expect(json(await check(client, { text: SAMPLE })).rule_ids.invalid).toEqual(["MSMED-99"]);
  });

  it("rejects today_iso without buyer_name, then answers the next call", async () => {
    const client = await connect();
    const bad = await check(client, { text: SAMPLE, today_iso: "2026-11-12" });
    expect(bad.isError).toBe(true);
    expect(bad.content[0]?.text).toBe("buyer_name and today_iso must be given together");
    expect(json(await check(client, { text: SAMPLE })).rule_ids.invalid).toEqual(["MSMED-99"]);
  });

  it("rejects text over 20,000 characters, accepts exactly 20,000, and keeps answering", async () => {
    const client = await connect();
    const tooLong = await check(client, { text: "a".repeat(20_001) });
    expect(tooLong.isError).toBe(true);
    const atLimit = await check(client, { text: "a".repeat(20_000) });
    expect(atLimit.isError).toBeFalsy();
    expect(json(await check(client, { text: SAMPLE })).rule_ids.valid).toEqual(["MSMED-16"]);
  });

  it("returns the invoice_facts error for an unknown buyer and does not echo the input", async () => {
    const client = await connect();
    const bad = await check(client, { text: SAMPLE, buyer_name: "Zorblax", today_iso: "2026-11-12" });
    const expected = invoiceFacts("Zorblax", "2026-11-12");
    expect(expected.ok).toBe(false);
    if (expected.ok) return;
    expect(bad.isError).toBe(true);
    expect(bad.content[0]?.text).toBe(expected.error);
    expect(bad.content[0]?.text).not.toContain("Zorblax");
    expect(json(await check(client, { text: SAMPLE })).rule_ids.valid).toEqual(["MSMED-16"]);
  });

  it("returns the invoice_facts error for an invalid today_iso", async () => {
    const client = await connect();
    const bad = await check(client, { text: SAMPLE, buyer_name: "Sharma Traders", today_iso: "2026-02-30" });
    const expected = invoiceFacts("Sharma Traders", "2026-02-30");
    expect(expected.ok).toBe(false);
    if (expected.ok) return;
    expect(bad.isError).toBe(true);
    expect(bad.content[0]?.text).toBe(expected.error);
    expect(json(await check(client, { text: SAMPLE })).rule_ids.valid).toEqual(["MSMED-16"]);
  });

  it("returns isError for an extra key and for a missing text, then keeps answering", async () => {
    const client = await connect();
    expect((await check(client, { text: SAMPLE, extra: 1 })).isError).toBe(true);
    expect((await check(client, {})).isError).toBe(true);
    expect(json(await check(client, { text: SAMPLE })).rule_ids.valid).toEqual(["MSMED-16"]);
  });
});
