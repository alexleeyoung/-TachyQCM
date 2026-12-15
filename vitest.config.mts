import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Unit tests cover utilities (src/lib) and Server Actions (src/actions) only, never React
// components: tests are .ts files in a Node environment (no DOM, no .tsx).
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // The "server-only" guard throws outside a React Server environment
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["node_modules/**", "src/components/**", "**/*.test.tsx"],
    environment: "node",
    // Call counts of vi.fn() start at zero in every test (implementations are kept)
    clearMocks: true,
  },
});
