import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createLegalServer } from "./create-server";

// stdout is the MCP channel: log to stderr only.
const server = createLegalServer();
await server.connect(new StdioServerTransport());
console.error("dues-legal: ready");

// Backup: with tsx 4.23.15 and SDK 1.32.2 the process already exits when stdin ends;
// this handler makes that explicit and closes the server first.
let closing = false;
const shutdown = (): void => {
  if (closing) return;
  closing = true;
  void server.close().finally(() => process.exit(0));
};
process.stdin.on("end", shutdown);
process.stdin.on("close", shutdown);
