import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: "/tmp/epoch-audio/.vite",
  configFile: false,
  server: { port: 0, host: "127.0.0.1", hmr: false, watch: null },
  test: { root: `${import.meta.dirname}/..`, include: ["*.test.ts"] },
} as any);
