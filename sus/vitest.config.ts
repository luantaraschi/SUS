import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "client", environment: "node", include: ["src/**/*.test.ts"] } },
      {
        test: {
          name: "convex",
          // Not "edge-runtime": its VM contexts crash Node 24 now and then, and
          // the run dies with every test green ("Worker exited unexpectedly").
          environment: "node",
          include: ["convex/**/*.test.ts"],
        },
      },
    ],
  },
});
