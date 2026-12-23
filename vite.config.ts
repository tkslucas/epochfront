import tailwindcss from "@tailwindcss/vite";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { configDefaults } from "vitest/config";

const root = import.meta.dirname;
const resources = path.join(root, "resources");

/** The maps the game offers; the others in resources/maps are for tests. */
const MAPS = [
  "world",
  "europeclassic",
  "pangaea",
  "asia",
  "southamerica",
  "africa",
  "northamerica",
  "caribbean",
  "japan",
  "britannia",
  "marenostrum",
  "mena",
  "australia",
  "fourislands",
  "aegean",
  "riodejaneiro",
];
const MAP_FILES = ["manifest.json", "map.bin", "map4x.bin", "thumbnail.webp"];

/** Copies what the game loads by URL; everything else is bundled. */
function shipResources(): Plugin {
  return {
    name: "ship-resources",
    apply: "build",
    closeBundle() {
      const out = path.join(root, "dist");
      const copy = (rel: string) => {
        const to = path.join(out, rel);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.cpSync(path.join(resources, rel), to, { recursive: true });
      };
      for (const map of MAPS) {
        for (const file of MAP_FILES) copy(`maps/${map}/${file}`);
      }
      copy("sounds");
      copy("atlases");
    },
  };
}

/** Chats only show a link's picture when its address is a whole one. */
function wholeShareLink(site: string | undefined): Plugin {
  return {
    name: "whole-share-link",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (html) =>
        site === undefined
          ? html
          : html.replace(
              'property="og:image" content="',
              `$&${site.replace(/\/$/, "")}`,
            ),
    },
  };
}

function buildId(): string {
  try {
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: root }).toString().trim();
    const dirty = git("status", "--porcelain", "--untracked-files=no") !== "";
    const sha = git("rev-parse", "--short=10", "HEAD");
    return dirty ? `${sha}-${Date.now().toString(36)}` : sha;
  } catch {
    return Date.now().toString(36);
  }
}

export default defineConfig(({ mode, command }) => ({
  root,
  publicDir: command === "serve" ? "resources" : false,
  // A second dev server needs a cache of its own.
  cacheDir: process.env.VITE_CACHE_DIR ?? "node_modules/.vite",
  define: {
    __BUILD__: JSON.stringify(
      process.env.BUILD_ID ?? (command === "build" ? buildId() : "dev"),
    ),
  },
  resolve: {
    tsconfigPaths: true,
    alias: { resources },
  },
  plugins: [
    tailwindcss(),
    shipResources(),
    wholeShareLink(loadEnv(mode, root, "SITE_").SITE_URL),
  ],
  worker: { format: "es" as const },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    chunkSizeWarningLimit: 1600,
    sourcemap: mode !== "production",
  },
  server: {
    port: 5173,
    hmr: process.env.NO_HMR === undefined ? undefined : false,
    proxy: {
      "/api": "http://127.0.0.1:8787",
      "/ws": { target: "ws://127.0.0.1:8787", ws: true },
    },
  },
  test: {
    globals: true,
    setupFiles: "./tests/setup.ts",
    // Node's own Web Storage shadows jsdom's.
    execArgv: ["--no-experimental-webstorage"],
    environment: "node",
    maxWorkers: 3,
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    exclude: [...configDefaults.exclude, "tests/perf/**"],
  },
}));
