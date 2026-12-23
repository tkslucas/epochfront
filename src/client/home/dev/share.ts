/**
 * Writes assets/share.jpg, the picture a link to the game unfurls into, from
 * the home page itself: run `npx vite`, then this with its address.
 */
import path from "node:path";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=metal"],
});
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  // The map then holds one good moment instead of moving.
  reducedMotion: "reduce",
});
await page.addInitScript(() => localStorage.setItem("epochfront.civ", "rome"));
await page.goto(process.argv[2] ?? "http://localhost:5173/");
await page.addStyleTag({
  content: `.hm-who, .hm-games, .hm-note, .hm-ways, .hm-foot { display: none !important }
    .hm-front { padding: 0 0 0 4rem !important; width: 100% !important }
    .hm-title h1 { font-size: 9rem !important }
    .hm-title p { font-size: 2.1rem !important }`,
});
await page.waitForSelector("ef-map[data-ready]");
await page.evaluate(() => document.fonts.ready);
// A resize redraws the map around the title in its new place.
await page.setViewportSize({ width: 1100, height: 630 });
await page.setViewportSize({ width: 1200, height: 630 });
await page.waitForTimeout(1500);
await page.screenshot({
  path: path.join(import.meta.dirname, "../assets/share.jpg"),
  type: "jpeg",
  quality: 86,
});
await browser.close();
