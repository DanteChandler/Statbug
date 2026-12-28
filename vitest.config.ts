import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

export default defineConfig({
  // The Plasmo tsconfig uses jsx: "preserve", which Vitest cannot run as is
  esbuild: { jsx: "automatic" },
  resolve: {
    // Same "~" alias as tsconfig.json and Plasmo
    alias: [
      {
        find: /^~(?=\w)/,
        replacement: fileURLToPath(new URL("./src/", import.meta.url))
      }
    ]
  },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    setupFiles: ["tests/helpers/setup.ts"],
    // Tip-off times are formatted in local time, so pin the timezone
    env: { TZ: "America/New_York" },
    restoreMocks: true,
    unstubGlobals: true
  }
})
