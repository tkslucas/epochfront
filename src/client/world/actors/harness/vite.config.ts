import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../../..");

export default defineConfig({
  root: here,
  cacheDir: "/tmp/epoch-actors/.vite",
  resolve: { tsconfigPaths: true, alias: { resources: path.join(repo, "resources") } },
  server: { port: 5182, strictPort: true, hmr: false, fs: { allow: [repo] } },
});
