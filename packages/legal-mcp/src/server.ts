import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createLegalServer } from "./create-server";

// stdout is the MCP channel: log to stderr only.
const server = createLegalServer();
await server.connect(new StdioServerTransport());
console.error("dues-legal: ready");

// StdioServerTransport (SDK 1.32.2) does not exit when stdin closes; without
// this a closed client session would leave a stray tsx process behind.
let closing = false;
const shutdown = (): void => {
  if (closing) return;
  closing = true;
  void server.close().finally(() => process.exit(0));
};
process.stdin.on("end", shutdown);
process.stdin.on("close", shutdown);
