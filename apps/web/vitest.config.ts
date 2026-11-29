import { defineConfig } from "vitest/config";

// Separate from vite.config.ts: the React Router and Cloudflare plugins don't run under Vitest.
export default defineConfig({
  test: {
    include: ["app/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    // Vitest empties CSS imports. Raw ones keep their text, so
    // breakpoints.test.ts can read the stylesheets.
    css: { include: [/\.css\?raw$/] },
    // The module cache keeps a file's import.meta.glob results when new files
    // match, so the tests would miss new migrations.
    fsModuleCache: false,
  },
});
