// node art.mjs  Pictures of every wonder and natural wonder for the cards, in src/client/panels/art.
import fs from "fs";
import path from "path";
import { chromium } from "playwright-core";
import { fileURLToPath } from "url";
import { createServer } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../../../panels/art");
fs.mkdirSync(out, { recursive: true });
const server = await createServer({
  configFile: path.join(here, "vite.config.ts"),
  root: here,
  logLevel: "error",
  server: { port: 5392, hmr: false },
});
await server.listen();
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--mute-audio", "--use-angle=metal"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForSelector("body[data-ready]", { timeout: 30000 });
  for (const sheet of ["wonders", "landmarks"]) {
    for (const id of await page.evaluate((s) => window.labels(s), sheet)) {
      const url = await page.evaluate(
        ([s, i]) => window.art(s, i, 520, 320),
        [sheet, id],
      );
      const data = Buffer.from(url.split(",")[1], "base64");
      fs.writeFileSync(path.join(out, `${id}.webp`), data);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
