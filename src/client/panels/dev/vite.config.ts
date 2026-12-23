import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { defineConfig } from "vite";

const root = path.resolve(import.meta.dirname, "../../../..");

/** npx vite --config src/client/panels/dev/vite.config.ts, then /?at=mid */
export default defineConfig({
  root: import.meta.dirname,
  cacheDir: path.join(root, "node_modules/.vite-panels"),
  resolve: {
    tsconfigPaths: true,
    alias: { resources: path.join(root, "resources") },
  },
  plugins: [tailwindcss()],
  server: { port: 5185, strictPort: true, hmr: false, fs: { allow: [root] } },
});
