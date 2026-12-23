/**
 * Real browsers against a running server: npm run live -- <check> <address>.
 * A third word, webkit or firefox, has the second player use that one.
 */
import type { RoomSettings } from "@openfront/shared/Protocol";
import fs from "node:fs";
import {
  type Browser,
  type BrowserContext,
  chromium,
  firefox,
  type Page,
  webkit,
} from "playwright-core";

const [check = "meet", base = "http://localhost:5173", other = "chrome"] =
  process.argv.slice(2);
const OUT = "out/live";
const LIMIT_S = 330;
const DUEL: RoomSettings = {
  map: "generated",
  world: { seed: 5, kind: "continents", size: "duel" },
  nations: 3,
  tribes: 8,
  difficulty: "Medium",
  speed: "blitz",
  twists: [],
} as RoomSettings;

type Player = { name: string; page: Page; context: BrowserContext };
/** What a player's own simulation says; equal ticks must give equal worlds. */
type World = {
  tick: number;
  choosing: boolean;
  seated: boolean;
  mine: number;
  sum: string;
};

const started = Date.now();
const say = (...words: unknown[]) =>
  console.log(((Date.now() - started) / 1000).toFixed(1).padStart(6), ...words);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const problems = new Map<string, number>();
const note = (text: string) =>
  problems.set(text, (problems.get(text) ?? 0) + 1);

async function until<T>(
  what: string,
  seconds: number,
  ask: () => Promise<T | null | false>,
): Promise<T> {
  const end = Date.now() + seconds * 1000;
  let trouble = "";
  while (Date.now() < end) {
    const answer = await ask().catch((e: Error) => {
      trouble = `, ${e.message.slice(0, 200)}`;
      return null;
    });
    if (answer) return answer;
    await wait(200);
  }
  throw new Error(`waited ${seconds} s for ${what}${trouble}`);
}

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    ...(process.platform === "darwin"
      ? ["--use-angle=metal"]
      : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]),
    "--mute-audio",
    "--disable-audio-output",
  ],
});
const second: Browser =
  other === "webkit"
    ? await webkit.launch({ executablePath: process.env.WEBKIT })
    : other === "firefox"
      ? await firefox.launch({
          // Without a display it has no WebGL.
          headless: process.env.DISPLAY === undefined,
          firefoxUserPrefs: { "webgl.force-enabled": true },
        })
      : browser;

async function join(room: string): Promise<Player[]> {
  // The first one in is the host.
  const a = await open("Ada", room);
  await a.page.getByRole("button", { name: "Start now" }).waitFor();
  const b = await open("Boris", room);
  await a.page.getByText("Boris", { exact: true }).waitFor();
  return [a, b];
}

async function open(name: string, path = "/"): Promise<Player> {
  const context = await (name === "Ada" ? browser : second).newContext({
    viewport: { width: 1100, height: 700 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("console", (m) => {
    if (m.type() === "error") note(`${name}: ${m.text().slice(0, 300)}`);
  });
  page.on("pageerror", (e) => note(`${name}: ${e.message.slice(0, 300)}`));
  // tsx names functions with a helper that pages don't have.
  await page.addInitScript("globalThis.__name = (f) => f");
  await page.addInitScript(
    ([who, solo]) => {
      // The flat view: runners draw without a graphics card.
      localStorage.setItem("epochfront.view", "strategic");
      localStorage.setItem("epochfront.slowDrawing", "true");
      localStorage.setItem("epochfront.username", who);
      localStorage.setItem("epochfront.solo", solo);
    },
    [name, JSON.stringify(DUEL)],
  );
  await page.goto(base + path, { waitUntil: "domcontentloaded" });
  say(name, "opened", path);
  return { name, page, context };
}

const world = ({ page }: Player): Promise<World | null> =>
  page.evaluate(() => {
    const bar = document.querySelector("ef-yields") as any;
    const game = bar?.context?.game;
    if (!game) return null;
    const all = game.players() as any[];
    const total = (of: (p: any) => number) =>
      Math.round(all.reduce((sum, p) => sum + of(p), 0));
    return {
      tick: game.ticks(),
      choosing: game.inSpawnPhase(),
      seated: !!game.myPlayer(),
      mine: game.myPlayer()?.numTilesOwned() ?? 0,
      sum: `land ${total((p) => p.numTilesOwned())}, gold ${total((p) => Number(p.gold()))}, troops ${total((p) => p.troops())}`,
    };
  });

const picture = ({ page }: Player, name: string) =>
  page.screenshot({ path: `${OUT}/${check}-${name}.png`, timeout: 60_000 });
const press = ({ page }: Player, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true }).click();
const inGame = (p: Player) =>
  until(`${p.name}'s game`, 90, async () => (await world(p)) !== null);
/** Clicks one of the good places to begin, as a person would on the map. */
const settle = (p: Player, place = 0) =>
  until("a place to settle", 30, async () => {
    const at = await p.page.evaluate((n) => {
      const { game, stage } = (window as any).session;
      if (game.myPlayer()?.hasSpawned() === true) return "settled";
      const near = game.epoch.starts
        .map((t: number) =>
          stage.transform.worldToScreenCoordinates({
            x: game.x(t),
            y: game.y(t),
          }),
        )
        .filter(
          (s: { x: number; y: number }) =>
            Math.abs(s.x - innerWidth / 2) < innerWidth * 0.4 &&
            Math.abs(s.y - innerHeight / 2) < innerHeight * 0.25,
        );
      return near[Math.min(n, near.length - 1)] ?? null;
    }, place);
    if (at === "settled") return true;
    if (at !== null) await p.page.mouse.click(at.x, at.y);
    return false;
  });
const tickOver = (p: Player, tick: number, seconds: number) =>
  until(`tick ${tick}`, seconds, async () => {
    const now = await world(p);
    return now !== null && now.tick > tick && now;
  });

/** Both must hold the same world whenever they are at the same tick. */
async function agree(a: Player, b: Player, times = 4): Promise<void> {
  const seen: World[][] = [[], []];
  let same = 0;
  await until(`${times} equal ticks`, 30 + times * 3, async () => {
    const now = await Promise.all([world(a), world(b)]);
    now.forEach((w, i) => w && seen[i].push(w));
    for (const x of seen[0]) {
      const y = seen[1].find((other) => other.tick === x.tick);
      if (y === undefined) continue;
      if (x.sum !== y.sum) {
        throw new Error(`tick ${x.tick}: ${x.sum} against ${y.sum}`);
      }
      same++;
      say("tick", x.tick, "agrees:", x.sum);
      seen[0] = seen[0].filter((w) => w.tick > x.tick + 8);
      seen[1] = seen[1].filter((w) => w.tick > x.tick + 8);
    }
    return same >= times;
  });
}

async function privateRoom(): Promise<string> {
  const made = await fetch(`${base}/api/rooms`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ settings: DUEL, name: "Test room" }),
  });
  if (!made.ok) throw new Error(`no room: ${made.status}`);
  const { id } = (await made.json()) as { id: string };
  return `/r/${id}`;
}

const checks: Record<string, () => Promise<void>> = {
  /** Two strangers pick the same map and end up in the same world. */
  async meet() {
    // These checks run at once: each has a map of its own.
    const map = other === "webkit" ? 2 : other === "firefox" ? 1 : 0;
    const [a, b] = [await open("Ada"), await open("Boris")];
    await a.page.locator("button.hm-game").nth(map).click();
    await a.page.waitForURL(/\/r\//);
    await b.page.locator("button.hm-game").nth(map).click();
    await b.page.waitForURL(/\/r\//);
    if (a.page.url() !== b.page.url()) throw new Error("two rooms");
    await a.page.getByText("Boris", { exact: true }).waitFor();
    await picture(a, "lobby");
    // With someone else as host, it starts when the time is up.
    await Promise.race([
      press(a, "Start now").catch(() => inGame(a)),
      inGame(a),
    ]);
    await inGame(b);
    await settle(a, 0);
    await settle(b, 1);
    // Another engine is only tested by what nations do once they are at it.
    if (other !== "chrome") await tickOver(a, 900, 120);
    await agree(a, b, other === "chrome" ? 4 : 12);
    await picture(b, "game");
  },
  /** A lost connection comes back by itself, with nothing missed. */
  async drop() {
    const room = await privateRoom();
    const [a, b] = await join(room);
    await press(a, "Start now");
    await Promise.all([inGame(a), inGame(b)]);
    await settle(a, 0);
    await settle(b, 1);
    await a.context.setOffline(true);
    // Being offline only keeps new connections from opening.
    await a.page.evaluate(() =>
      (window as any).session.transport.socket.close(),
    );
    await wait(3000);
    const { tick } = (await world(a))!;
    await wait(4000);
    await picture(a, "offline");
    if ((await world(a))!.tick > tick) throw new Error("it was never cut off");
    await a.context.setOffline(false);
    const from = Date.now();
    await tickOver(a, tick + 50, 40);
    say("back after", Date.now() - from, "ms");
    await agree(a, b);
  },
  /** Someone arrives late, takes a nation and sees the same world. */
  async late() {
    const room = await privateRoom();
    const a = await open("Ada", room);
    await press(a, "Start now");
    await inGame(a);
    await settle(a);
    await tickOver(a, 150, 60);
    const b = await open("Boris", room);
    await press(b, "Join");
    const from = Date.now();
    await inGame(b);
    say("in after", Date.now() - from, "ms");
    await agree(a, b);
    const { seated, mine } = (await world(b))!;
    if (!seated) throw new Error("the late one got no nation");
    // On a slow machine it can fall before the page has caught up.
    say(mine > 0 ? `holds ${mine} tiles` : "conquered while loading");
    await picture(b, "late");
  },
  /** Friends who play again meet in the same new room. */
  async again() {
    const room = await privateRoom();
    const both = await join(room);
    await press(both[0], "Start now");
    await Promise.all(both.map(inGame));
    await Promise.all(
      both.map(({ page }) =>
        page.evaluate(() => {
          const asked = new CustomEvent("epochfront:play-again", {
            cancelable: true,
          });
          window.dispatchEvent(asked);
        }),
      ),
    );
    const places = await until("the next room", 40, async () => {
      const now = both.map(({ page }) => new URL(page.url()).pathname);
      return now.every((p) => p.startsWith("/r/") && p !== room) && now;
    });
    say("went on to", ...places);
    if (places[0] !== places[1]) throw new Error("they were parted");
    await both[0].page.getByText("Boris", { exact: true }).waitFor();
    await picture(both[0], "lobby");
  },
  /** A solo game runs to its end, and Play again starts another. */
  async end() {
    const a = await open("Ada");
    await press(a, /^Solo/);
    await inGame(a);
    await settle(a);
    for (let i = 0; i < 3; i++) await a.page.keyboard.press("Period");
    await a.page.locator(".ef-chronicle").waitFor({ timeout: 170_000 });
    say("ended at tick", (await world(a))!.tick);
    await wait(2500);
    await picture(a, "chronicle");
    await press(a, "Play again");
    const next = await until("a new game", 60, async () => {
      const now = await world(a);
      return now !== null && now.tick < 100 && now;
    });
    say("again, at tick", next.tick);
    await picture(a, "again");
  },
};

fs.mkdirSync(OUT, { recursive: true });
const giveUp = setTimeout(() => {
  say("gave up");
  process.exit(1);
}, LIMIT_S * 1000);
let failed = false;
try {
  await checks[check]();
  say(check, "passed");
} catch (e) {
  failed = true;
  say(check, "FAILED:", (e as Error).message.slice(0, 600));
  const pages = [...new Set([browser, second])]
    .flatMap((b) => b.contexts())
    .flatMap((c) => c.pages());
  for (const [i, page] of pages.entries()) {
    await page
      .screenshot({ path: `${OUT}/${check}-failed-${i}.png`, timeout: 20_000 })
      .catch(() => {});
  }
}
for (const [text, times] of problems) say(`${times}x`, text);
clearTimeout(giveUp);
await Promise.race([
  Promise.all([browser.close(), second.close()]),
  wait(3000),
]);
process.exit(failed ? 1 : 0);
