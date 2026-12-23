import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright-core";
import { createServer } from "vite";

export const OUT = "/tmp/epoch-audio";

/** Opens the page in headless Chrome, and always closes what it opened. */
export async function withPage(work: (page: Page) => Promise<void>) {
  mkdirSync(OUT, { recursive: true });
  const server = await createServer({
    configFile: `${import.meta.dirname}/vite.config.ts`,
    logLevel: "error",
  });
  await server.listen();
  const { port } = server.httpServer!.address() as { port: number };
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--mute-audio"],
  });
  try {
    const page = await (await browser.newContext()).newPage();
    page.on("pageerror", (e) => console.error("page:", e.message));
    page.on(
      "console",
      (m) => m.type() === "error" && console.error("console:", m.text()),
    );
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => "render" in window);
    await work(page);
  } finally {
    await browser.close();
    await server.close();
  }
}

/** 32-bit float WAV. */
export function save(name: string, base64: string, rate = 48000) {
  const data = Buffer.from(base64, "base64");
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(3, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 8, 28);
  head.writeUInt16LE(8, 32);
  head.writeUInt16LE(32, 34);
  head.write("data", 36);
  head.writeUInt32LE(data.length, 40);
  writeFileSync(`${OUT}/${name}.wav`, Buffer.concat([head, data]));
}
