// Req 5.3, 5.1: the server never needs a database or the network. DATABASE_URL is removed and any
// fetch throws. A local copy: the agent package's fetch guard must not be imported here.
delete process.env.DATABASE_URL;
globalThis.fetch = () => {
  throw new Error("legal-mcp tests must not use the network (fetch was called)");
};
