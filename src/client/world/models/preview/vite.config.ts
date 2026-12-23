import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root,
  cacheDir: "/tmp/epoch-models/.vite",
  server: { fs: { allow: [path.resolve(root, "../../../../..")] } },
});
