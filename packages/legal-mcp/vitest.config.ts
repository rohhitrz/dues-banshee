import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    setupFiles: ["test/setup.ts"],
    // The stdio smoke test (task 4) spawns a real child process.
    testTimeout: 30_000,
  },
});
