// node shot.mjs name "query" [w] [h] ["js to run in the page"] [wait ms]
import fs from "node:fs";
import { chromium } from "playwright-core";

fs.mkdirSync("/tmp/epoch-panels", { recursive: true });
const jobs = JSON.parse(process.argv[2]);
// Never outlives a stuck page.
setTimeout(() => {
  console.log("gave up after 85 s");
  void browser?.close().finally(() => process.exit(1));
}, 85_000).unref();
let browser;
browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=metal", "--mute-audio"],
});
try {
  for (const job of jobs) {
    const {
      name,
      q = "",
      w = 1440,
      h = 900,
      run,
      wait = 500,
      touch = w < 600,
      base = "http://localhost:5185/",
    } = job;
    const page = await browser.newPage({
      viewport: { width: w, height: h },
      hasTouch: touch,
      deviceScaleFactor: w < 600 ? 2 : 1,
      reducedMotion: job.still ? "reduce" : "no-preference",
    });
    page.on("pageerror", (e) =>
      console.log(name, "ERROR", e.message.slice(0, 400)),
    );
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "log")
        console.log(name, m.type(), m.text().slice(0, 300));
    });
    const began = Date.now();
    await page.goto(base + q);
    await page.waitForFunction(
      () => (window.world ?? window.session?.game) !== undefined,
      null,
      { timeout: 45000 },
    );
    await page.waitForTimeout(500);
    for (const step of [run ?? []].flat()) {
      if (typeof step === "number") await page.waitForTimeout(step);
      else if (step.startsWith("click:"))
        await page.click(step.slice(6), { timeout: 4000 });
      else if (step.startsWith("hover:"))
        await page.hover(step.slice(6), { timeout: 4000 });
      else if (step.startsWith("tap:"))
        await page.tap(step.slice(4), { timeout: 4000 });
      else if (step.startsWith("key:"))
        await page.keyboard.press(step.slice(4));
      else if (step.startsWith("shot:"))
        await page.screenshot({
          path: `/tmp/epoch-panels/${step.slice(5)}.png`,
        });
      else {
        const out = await page.evaluate(step);
        if (out !== undefined && out !== null)
          console.log(name, "->", JSON.stringify(out).slice(0, 600));
      }
    }
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `/tmp/epoch-panels/${name}.png` });
    console.log(name, `${Date.now() - began} ms`);
    await page.close();
  }
} catch (e) {
  console.log("FAILED", String(e).slice(0, 600));
} finally {
  // Chrome can take long to say goodbye; leaving takes it along.
  await Promise.race([
    browser.close(),
    new Promise((r) => setTimeout(r, 4000)),
  ]);
  process.exit();
}
