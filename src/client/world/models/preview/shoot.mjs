// node shoot.mjs [owner=name | name:cell[:pitch[:yaw[:only[:columns[:tag]]]]]]...  Saves contact sheets to /tmp/epoch-models.
// NIGHT=1 shows them after dark; OUT and PORT are where to save and which port to use.
import fs from "fs";
import path from "path";
import { chromium } from "playwright-core";
import { fileURLToPath } from "url";
import { createServer } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.env.OUT ?? "/tmp/epoch-models";
const night = process.env.NIGHT === "1";
fs.mkdirSync(out, { recursive: true });
const server = await createServer({
  configFile: path.join(here, "vite.config.ts"),
  root: here,
  logLevel: "error",
  server: { port: +(process.env.PORT ?? 5391), hmr: false },
});
await server.listen();
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--mute-audio", "--use-angle=metal"],
});
try {
  const t0 = Date.now();
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
  });
  page.on("pageerror", (e) => console.error(e.message));
  page.on("console", (m) => m.type() === "error" && console.error(m.text()));
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForSelector("body[data-ready]", { timeout: 30000 });
  for (const arg of process.argv.slice(2)) {
    const [name, cell = "300", pitch, yaw, only, columns, tag] = arg.split(":");
    if (name.startsWith("owner=")) {
      console.log(
        JSON.stringify(
          await page.evaluate((s) => window.ownerShares(s), name.slice(6)),
        ),
      );
      continue;
    }
    const n = (v) => (v ? Number(v) : undefined);
    await page.evaluate(
      ([a, b]) => window.render(a, b),
      [
        name,
        {
          cell: n(cell),
          pitch: n(pitch),
          yaw: n(yaw),
          only: only || undefined,
          columns: n(columns),
          night,
        },
      ],
    );
    const file = path.join(out, `${tag || name}-${cell}${night ? "-night" : ""}.png`);
    await page.locator("#sheet").screenshot({ path: file });
    console.log(file, Date.now() - t0);
  }
} finally {
  await browser.close();
  await server.close();
}
