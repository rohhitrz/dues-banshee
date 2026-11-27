import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { checkDraft } from "./check-draft";
import { invoiceFacts } from "./facts";
import { listRules } from "./rules";

type ToolResult = { content: { type: "text"; text: string }[]; isError?: true };

function ok(result: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
}

function fail(error: string): ToolResult {
  return { isError: true, content: [{ type: "text", text: error }] };
}

/** The dues-legal MCP server with its tools registered. Not connected to any transport. */
export function createLegalServer(): McpServer {
  const server = new McpServer({ name: "dues-legal", version: "0.0.0" });

  server.registerTool(
    "invoice_facts",
    {
      description:
        "Engine facts for one demo invoice on a given day: principal, MSMED-15 due date, days overdue, " +
        "MSMED-16 interest and the 31 March tax bomb (IT-43BH). Amounts are paise plus formatINR text. " +
        "Read-only; values come straight from the legal engine.",
      inputSchema: z.object({ buyer_name: z.string(), today_iso: z.string() }).strict(),
    },
    (args) => {
      console.error("dues-legal: invoice_facts");
      const result = invoiceFacts(args.buyer_name, args.today_iso);
      return result.ok ? ok(result.facts) : fail(result.error);
    },
  );

  server.registerTool(
    "list_rules",
    {
      description:
        "Every valid rule ID (MSMED-15, IT-43BH, …) with a one-line summary and its legal source. " +
        "Use it to check that a cited rule ID exists. Read-only; takes no input.",
      inputSchema: z.object({}).strict(),
    },
    () => {
      console.error("dues-legal: list_rules");
      return ok(listRules());
    },
  );

  server.registerTool(
    "check_draft",
    {
      description:
        "Mechanically lists every rule ID (MSMED-…, IT-…) in a draft, split into valid and invalid against " +
        "the engine, and every ₹ amount as written with its paise when it parses. Give buyer_name and " +
        "today_iso together to also get the invoice_facts to compare against. No verdict, no rewriting. Read-only.",
      inputSchema: z
        .object({
          text: z.string().max(20_000),
          buyer_name: z.string().optional(),
          today_iso: z.string().optional(),
        })
        .strict(),
    },
    (args) => {
      console.error("dues-legal: check_draft");
      const outcome = checkDraft(args);
      return outcome.ok ? ok(outcome.result) : fail(outcome.error);
    },
  );

  return server;
}
