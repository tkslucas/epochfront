// node shoot.mjs scene[:arg]...  Draws scripted scenes and saves them to /tmp/epoch-actors.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { SCENES } from "./scenes.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = "/tmp/epoch-actors";
fs.mkdirSync(out, { recursive: true });
const server = await createServer({ configFile: path.join(here, "vite.config.ts"), logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--disable-audio-output", "--use-angle=metal", "--enable-gpu"] });
try {
  for (const arg of process.argv.slice(2)) {
    const [name, a, b] = arg.split(":");
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on("pageerror", (e) => console.error("page:", e.message));
    page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && console.error("console:", m.text().slice(0, 900)));
    await page.goto(`${server.resolvedUrls.local[0]}?dpr=${["stress", "gpu", "parts"].includes(name) ? 2 : 1}`, { timeout: 120000 });
    await page.waitForSelector("body[data-ready]", { timeout: 40000 });
    await page.waitForTimeout(500);
    const shot = async (tag) => {
      const file = path.join(out, `${tag}.png`);
      await page.screenshot({ path: file });
      console.log(file);
    };
    /** A contact sheet: `steps` run in turn, each caught after it. */
    const sheet = async (tag, steps, columns = 3, clip = undefined) => {
      const shots = [];
      for (const [label, fn, arg] of steps) {
        await page.evaluate(fn, arg);
        const png = await page.screenshot({ clip, type: "jpeg", quality: 92 });
        shots.push(`<figure><img src="data:image/jpeg;base64,${png.toString("base64")}"><figcaption>${label}</figcaption></figure>`);
      }
      const board = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await board.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:repeat(${columns},1fr);gap:4px}figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:6px;top:4px;color:#fff;font:14px sans-serif;text-shadow:0 0 3px #000}</style>${shots.join("")}`);
      const file = path.join(out, `${tag}.png`);
      await board.screenshot({ path: file, fullPage: true });
      await board.close();
      console.log(file);
    };
    const t = Date.now();
    await SCENES[name]({ page, shot, sheet, a, b, log: (...x) => console.log(...x) });
    console.log(name, `${Date.now() - t} ms`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
