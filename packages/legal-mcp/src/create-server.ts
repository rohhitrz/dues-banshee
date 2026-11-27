import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { invoiceFacts } from "./facts";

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

  return server;
}
