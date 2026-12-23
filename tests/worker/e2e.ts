/*
 * Plays whole games against `wrangler dev`: npx tsx tests/worker/e2e.ts
 * Takes about a minute and leaves nothing running.
 */
import type { Intent, Turn } from "@openfront/engine-api/Schemas";
import {
  type ClientFrame,
  decodeServerFrame,
  encodeClientFrame,
  RoomClose,
  type RoomInfo,
  type ServerFrame,
  wireContext,
} from "@openfront/shared/Protocol";
import type { ZbContext } from "@openfront/zbin";
import assert from "node:assert/strict";
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

const PORT = 8791;
const SITE = `http://127.0.0.1:${PORT}`;
const WRANGLER = "node_modules/.bin/wrangler";
const dir = mkdtempSync(join(tmpdir(), "epochfront-e2e-"));
const env = {
  ...process.env,
  WRANGLER_SEND_METRICS: "false",
  WRANGLER_HIDE_BANNER: "true",
};

const started = Date.now();
const say = (what: string) =>
  console.log(
    `${((Date.now() - started) / 1000).toFixed(1).padStart(5)}s  ${what}`,
  );

let server: ChildProcess | null = null;
let output = "";

/** Runs what was bundled, so edits to the source can't reload it halfway. */
async function serve(build: string): Promise<void> {
  const args = `dev --config ${dir}/wrangler.jsonc --no-bundle --persist-to ${dir}/state --port ${PORT} --ip 127.0.0.1 --inspector-port 0 --var BUILD:${build} --show-interactive-dev-session=false`;
  server = spawn(WRANGLER, args.split(" "), { env, detached: true });
  server.stdout!.on("data", (data) => (output += data));
  server.stderr!.on("data", (data) => (output += data));
  for (let i = 0; i < 240; i++) {
    const up = await fetch(`${SITE}/api/nothing`).catch(() => null);
    if (up?.status === 404) return;
    await sleep(250);
  }
  throw new Error("wrangler dev didn't start");
}

function kill(): void {
  // The whole group, workerd included, with no chance to say goodbye.
  if (server?.pid !== undefined) process.kill(-server.pid, "SIGKILL");
  server = null;
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    kill();
    process.exit(1);
  });
}

const events = (event: string) => output.split(`"event":"${event}"`).length - 1;

/** A client that keeps the turns it is sent, and insists on their order. */
class Player {
  readonly token = crypto.randomUUID();
  turns: Turn[] = [];
  frames: ServerFrame[] = [];
  /** How far behind the beat each live turn arrived, by turn. */
  lags: { turn: number; at: number; lag: number }[] = [];
  closed: number | null = null;
  private ws: WebSocket | null = null;
  private ctx: ZbContext | undefined;
  private heard = () => {};

  constructor(
    readonly name: string,
    public build = "one",
  ) {}

  /** Resolves once the room answers, one way or the other. */
  async enter(room: string): Promise<this> {
    this.closed = null;
    const ws = new WebSocket(
      `ws://127.0.0.1:${PORT}/ws/${room}?b=${this.build}`,
    );
    this.ws = ws;
    ws.binaryType = "arraybuffer";
    ws.onopen = () =>
      this.send({
        type: "join",
        token: this.token,
        username: this.name,
        civ: null,
        have: this.turns.length,
      });
    ws.onclose = ({ code }) => {
      if (this.ws !== ws) return;
      this.closed = code;
      this.heard();
    };
    ws.onmessage = ({ data }) => {
      if (this.ws === ws) this.receive(new Uint8Array(data as ArrayBuffer));
    };
    const before = this.frames.length;
    await this.until(() => this.closed !== null || this.frames.length > before);
    return this;
  }

  private receive(bytes: Uint8Array): void {
    const frame = decodeServerFrame(bytes, this.ctx);
    if (frame.type === "start") this.ctx = wireContext(frame.info.players);
    const news =
      frame.type === "start"
        ? frame.turns
        : frame.type === "turn"
          ? [frame.turn]
          : [];
    for (const turn of news) {
      assert.equal(turn.turnNumber, this.turns.length, `${this.name}'s turns`);
      this.turns.push(turn);
      if (turn.turnNumber % 10 === 0) {
        this.send({
          type: "hash",
          turn: turn.turnNumber,
          hash: turn.turnNumber,
        });
      }
    }
    if (frame.type === "turn") {
      const turn = frame.turn.turnNumber;
      const at = performance.now();
      this.lags.push({ turn, at, lag: at - turn * 100 });
    }
    this.frames.push(frame);
    this.heard();
  }

  async until(done: () => boolean, ms = 30_000): Promise<void> {
    const late = setTimeout(
      () => this.fail(new Error(`${this.name} waited too long`)),
      ms,
    );
    await new Promise<void>((resolve, reject) => {
      this.fail = reject;
      this.heard = () => done() && resolve();
      this.heard();
    }).finally(() => clearTimeout(late));
  }
  private fail: (error: Error) => void = () => {};

  send(frame: ClientFrame): void {
    this.ws!.send(encodeClientFrame(frame, this.ctx));
  }

  order(intent: Intent): void {
    this.send({ type: "intent", intent });
  }

  async leave(): Promise<void> {
    const ws = this.ws!;
    this.ws = null;
    const closing = new Promise<boolean>((resolve) => {
      ws.onclose = () => resolve(true);
    });
    ws.close(1000);
    const closed = await Promise.race([closing, sleep(5000, false)]);
    assert.ok(closed, `the room left ${this.name}'s socket hanging`);
  }

  /** A page reload: same player, nothing in memory. */
  reload(build: string): void {
    this.build = build;
    this.turns = [];
    this.ctx = undefined;
  }

  /** Turns a second. Only the promptest turns count, so a slow machine can't skew it. */
  get pace(): number {
    const third = Math.floor(this.lags.length / 3);
    const [first, last] = [this.lags.slice(0, third), this.lags.slice(-third)];
    const best = (part: typeof first) => Math.min(...part.map((l) => l.lag));
    const drift = (best(last) - best(first)) / (last[0].at - first[0].at);
    return 10 * (1 - drift);
  }

  get you(): string {
    const frame = this.last("start") ?? this.last("lobby");
    return frame!.you;
  }

  last<T extends ServerFrame["type"]>(type: T) {
    return this.frames.findLast((f) => f.type === type) as
      | Extract<ServerFrame, { type: T }>
      | undefined;
  }

  get intents() {
    return this.turns.flatMap((turn) => turn.intents);
  }
}

async function get<T>(path: string): Promise<T> {
  return (await (await fetch(SITE + path)).json()) as T;
}

async function newRoom(body: unknown = {}): Promise<string> {
  const response = await fetch(`${SITE}/api/rooms`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 201);
  return ((await response.json()) as { id: string }).id;
}

/** Everyone gives orders at random for a while. */
async function play(players: Player[], ms: number): Promise<void> {
  for (const end = Date.now() + ms; Date.now() < end;) {
    const player = players[Math.floor(Math.random() * players.length)];
    player.order({
      type: "attack",
      targetID: Math.random() < 0.5 ? null : player.you,
      troops: Math.random() * 1e5,
    });
    await sleep(Math.random() * 250);
  }
}

/** Waits for the same turn everywhere, then compares every turn. */
async function same(players: Player[]): Promise<void> {
  const at = Math.max(...players.map((p) => p.turns.length)) + 2;
  await Promise.all(players.map((p) => p.until(() => p.turns.length >= at)));
  const logs = players.map((p) => JSON.stringify(p.turns.slice(0, at)));
  assert.equal(new Set(logs).size, 1, "turn logs differ");
}

/** The directory and the disk hear of things a moment later. */
async function soon(
  look: () => Promise<unknown>,
  want: unknown,
): Promise<void> {
  for (let i = 0; i < 100; i++) {
    if (isDeepStrictEqual(await look(), want)) return;
    await sleep(100);
  }
  assert.deepEqual(await look(), want);
}

const phases = async () =>
  (await get<RoomInfo[]>("/api/rooms")).map((room) => room.phase);

/** One of each open game is always there to join. */
const LOBBIES = ["lobby", "lobby", "lobby"];

async function web(): Promise<void> {
  // A link preview, then a browser.
  for (const mode of ["", "navigate"]) {
    for (const path of ["/", "/r/abcdefgh"]) {
      const headers = { "sec-fetch-mode": mode };
      const page = await fetch(SITE + path, { headers });
      assert.match(await page.text(), /e2e client/, path);
    }
  }
  const rooms = await get<RoomInfo[]>("/api/rooms");
  assert.deepEqual(
    rooms.map((r) => r.phase),
    LOBBIES,
  );
  assert.equal((await fetch(`${SITE}/api/rooms/nosuchid`)).status, 404);
  const bad = await fetch(`${SITE}/api/rooms`, {
    method: "POST",
    body: JSON.stringify({ settings: { nations: 5000 } }),
  });
  assert.equal(bad.status, 400);
  assert.equal((await fetch(`${SITE}/ws/abcdefgh`)).status, 426);
  assert.equal(
    (await new Player("Nobody").enter("nosuchid")).closed,
    RoomClose.Over,
  );
  assert.equal(
    (await new Player("Stale", "older").enter(rooms[0].id)).closed,
    RoomClose.Version,
  );
  say("pages, rooms and refusals are right");
}

async function openRoom(): Promise<void> {
  const [lobby] = await get<RoomInfo[]>("/api/rooms");
  const player = await new Player("Early").enter(lobby.id);
  const at = Date.now();
  const startsIn = player.last("lobby")!.room.startsIn!;
  assert.ok(startsIn > 19_000 && startsIn <= 20_000, `${startsIn} ms to go`);
  const slept = events("restored");
  await player.until(() => player.last("start") !== undefined, 60_000);
  const waited = Date.now() - at;
  assert.ok(waited > 19_000, `started after ${waited} ms`);
  await player.until(() => player.turns.length >= 10);
  await soon(phases, [...LOBBIES, "playing"]);
  const game = (await get<RoomInfo[]>("/api/rooms")).at(-1)!;
  assert.equal(game.id, lobby.id);
  assert.equal(game.members.length, 1);
  await player.leave();
  await soon(phases, LOBBIES);
  const nap = events("restored") > slept ? "asleep in between" : "awake";
  say(`open room started after ${(waited / 1000).toFixed(1)} s, ${nap}`);
}

async function wholeGame(): Promise<{ id: string; players: Player[] }> {
  const id = await newRoom({ name: "Friends" });
  const [ana, bob, cyd] = ["Ana", "Bob", "Cyd"].map((n) => new Player(n));
  for (const p of [ana, bob, cyd]) await p.enter(id);
  const { room } = cyd.last("lobby")!;
  assert.equal(room.name, "Friends");
  assert.equal(room.host, ana.you);
  assert.notEqual(room.settings.world.seed, 0);
  ana.send({ type: "begin" });
  await cyd.until(() => cyd.last("start") !== undefined);

  await play([ana, bob, cyd], 3000);
  await bob.leave();
  await play([ana, cyd], 1500);
  await bob.enter(id);
  await play([ana, bob, cyd], 1500);
  await same([ana, bob, cyd]);
  const pace = ana.pace.toFixed(2);
  assert.ok(Math.abs(ana.pace - 10) < 0.3, `${pace} turns a second`);
  say(`three players, one dropped and back: same log, ${pace} turns/s`);

  const dia = await new Player("Dia").enter(id);
  await play([ana, bob, cyd, dia], 2000);
  const everyone = [ana, bob, cyd, dia];
  await same(everyone);
  assert.deepEqual(
    dia.intents.filter((i) => i.type === "takeover"),
    [{ type: "takeover", username: "Dia", clientID: dia.you }],
  );
  assert.ok(
    dia.intents.some((i) => i.type === "attack" && i.clientID === dia.you),
  );
  say("a late joiner caught up and took a nation: same log");

  const tab = new Player("Ana");
  Object.assign(tab, { token: ana.token });
  await tab.enter(id);
  await ana.until(() => ana.closed !== null);
  assert.equal(ana.closed, RoomClose.Replaced);
  await tab.leave();
  await ana.enter(id);
  say("a second tab replaced the first");

  await same(everyone);
  for (const p of everyone) await p.leave();
  const held = Math.max(...everyone.map((p) => p.turns.length));
  const slept = events("restored");
  await sleep(12_000);
  for (const p of everyone.toReversed()) await p.enter(id);
  const { turns } = dia.last("start")!;
  assert.ok(
    turns.length <= 10,
    `${turns.length} turns passed with nobody there`,
  );
  await play(everyone, 1500);
  await same(everyone);
  assert.ok(events("restored") > slept, "the room never slept");
  say(
    `all left at turn ${held} and came back: it slept, and the log is the same`,
  );
  return { id, players: everyone };
}

async function crash(id: string, players: Player[]): Promise<void> {
  // Killed with orders on their way.
  await Promise.all([play(players, 3000), sleep(2500).then(kill)]);
  await Promise.all(players.map((p) => p.until(() => p.closed !== null)));
  const held = players.map((p) => p.turns.length);
  const kept = players.map((p) => JSON.stringify(p.turns));
  await serve("one");
  for (const p of players) await p.enter(id);
  await play(players, 1500);
  await same(players);
  players.forEach((p, i) =>
    assert.equal(JSON.stringify(p.turns.slice(0, held[i])), kept[i]),
  );
  const skipped = players[0].last("start")!.turns.length;
  assert.ok(skipped <= 60, `skipped ${skipped} turns`);
  say(
    `killed at turn ${Math.max(...held)}: everyone resumed, ${skipped} quiet turns were skipped`,
  );
}

async function newBuild(id: string, players: Player[]): Promise<void> {
  const before = JSON.stringify(players[0].turns);
  const held = players[0].turns.length;
  kill();
  await serve("two");
  for (const p of players) {
    assert.equal((await p.enter(id)).closed, RoomClose.Version);
    p.reload("two");
    await p.enter(id);
  }
  await same(players);
  assert.equal(JSON.stringify(players[0].turns.slice(0, held)), before);
  await soon(phases, LOBBIES);
  say(`a new build: all ${players.length} reloaded into the same game`);

  for (const p of players.slice(0, 3)) {
    p.send({ type: "winner", winner: ["player", players[0].you], stats: {} });
  }
  const phase = async () => (await get<RoomInfo>(`/api/rooms/${id}`)).phase;
  await soon(phase, "over");
  await same(players);
  say("won, and still running for a look around");
  for (const p of players) await p.leave();
}

try {
  mkdirSync(join(dir, "dist"));
  writeFileSync(join(dir, "dist/index.html"), "<title>e2e client</title>");
  const bundle = `deploy --dry-run --outdir ${dir}/bundle --assets ${dir}/dist`;
  execFileSync(WRANGLER, bundle.split(" "), { env, stdio: "pipe" });
  const config = readFileSync("wrangler.jsonc", "utf8")
    .replace("src/worker/index.ts", `${dir}/bundle/index.js`)
    .replace('"./dist"', JSON.stringify(`${dir}/dist`));
  writeFileSync(join(dir, "wrangler.jsonc"), config);
  await serve("one");
  say("bundled and serving");
  await web();
  const [{ id, players }] = await Promise.all([wholeGame(), openRoom()]);
  await crash(id, players);
  await newBuild(id, players);
  assert.equal(events("crashed") + events("failed"), 0, "errors in the log");
  say("all good");
} catch (error) {
  console.error(output.split("\n").slice(-40).join("\n"));
  console.error(error);
  process.exitCode = 1;
} finally {
  kill();
  rmSync(dir, { recursive: true, force: true });
}
process.exit();
