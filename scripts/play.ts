/** Plays a game with only AI nations and prints how it went, for balancing. */
import { AGES } from "@openfront/engine-api/epoch/Ages";
import type { Moment } from "@openfront/engine-api/epoch/State";
import { TECH_BASE_COST } from "@openfront/engine-api/epoch/Techs";
import {
  CustomGameMap,
  Difficulty,
  GameMapSize,
  GameMapType,
  GameType,
  PlayerType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { GameUpdateType } from "@openfront/engine-api/game/GameUpdates";
import type { MapFiles } from "@openfront/engine-api/game/MapFiles";
import type { GameStartInfo, WorldKind, WorldSize } from "@openfront/engine-api/Schemas";
import {
  HOME_GROUND,
  REACH_FLOOR,
  REACH_SHARES,
  TRADE_CEILING,
  WAR_PACE,
} from "@openfront/engine-lib/epoch/Rules";
import { generateWorld } from "@openfront/engine-lib/worldgen/index";
import { createGameRunner } from "@openfront/engine/GameRunner";
import { defaultRoomSettings, toGameConfig, WORLD_CROWD } from "@openfront/shared/Protocol";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const { values: arg } = parseArgs({
  options: {
    map: { type: "string", default: "generated" },
    kind: { type: "string", default: "continents" },
    size: { type: "string", default: "small" },
    seed: { type: "string", default: "7" },
    minutes: { type: "string", default: "12" },
    speed: { type: "string", default: "standard" },
    difficulty: { type: "string", default: "Hard" },
    every: { type: "string", default: "2" },
    /** Seconds of real time after which it stops and reports. */
    budget: { type: "string", default: "50" },
    rows: { type: "string", default: "5" },
    moments: { type: "boolean", default: false },
    json: { type: "boolean", default: false },
    /** Rule tables to try, as JSON: {"WAR_PACE": [...]}. */
    tune: { type: "string", default: "{}" },
  },
});
const log = console.log;
const tables: Record<string, number[]> = {
  TECH_BASE_COST: TECH_BASE_COST as unknown as number[],
  WAR_PACE,
  HOME_GROUND,
  REACH_SHARES,
  REACH_FLOOR,
  TRADE_CEILING,
};
for (const [table, row] of Object.entries(JSON.parse(arg.tune) as object)) {
  Object.assign(tables[table], row);
}
console.log = console.warn = console.debug = () => {};

function realMap(name: string): MapFiles {
  const dir = path.join("resources/maps", name.toLowerCase().replaceAll(" ", ""));
  const bin = (f: string) => new Uint8Array(fs.readFileSync(path.join(dir, f)));
  return {
    map: name as GameMapType,
    mapSize: GameMapSize.Normal,
    manifest: JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")),
    mapBin: bin("map.bin"),
    map4xBin: bin("map4x.bin"),
  };
}

const seed = Number(arg.seed);
const settings = {
  ...defaultRoomSettings(seed),
  ...WORLD_CROWD[arg.size as WorldSize],
  difficulty: arg.difficulty as Difficulty,
  speed: arg.speed as "standard",
  world: { seed, kind: arg.kind as WorldKind, size: arg.size as WorldSize },
  map: arg.map as "generated",
};
const config = toGameConfig(settings, GameType.Singleplayer);
const start: GameStartInfo = {
  gameID: `play${String(seed).padStart(4, "0")}`,
  lobbyCreatedAt: 0,
  config,
  players: [],
};
const files =
  config.gameMap === CustomGameMap
    ? generateWorld(settings.world, settings.nations + 4)
    : realMap(config.gameMap);

const moments: string[] = [];
const ageAt: number[][] = AGES.map(() => []);
let winner = "";
const runner = await createGameRunner(start, undefined, files, (gu) => {
  if ("errMsg" in gu) throw new Error(`${gu.errMsg}\n${gu.stack}`);
  for (const u of gu.updates[GameUpdateType.Epoch]) {
    for (const m of (u.moments ?? []) as (Moment & { tick: number })[]) {
      if (m.kind === "age") ageAt[m.age].push(m.tick);
      if (/wonder_(built|taken|fallen)|conquest|voyage|heritage/.test(m.kind)) {
        const who = runner.game.playerBySmallID(m.player);
        const { kind, player: _, tick, ...rest } = m;
        moments.push(
          `${clock(tick)} ${who.isPlayer() ? who.name() : "?"} ${kind} ${JSON.stringify(rest)}`,
        );
      }
    }
    if (u.victory) winner = `${name(u.victory.player)} by ${u.victory.how}`;
  }
});
const { game } = runner;
const name = (id: number) => {
  const p = game.playerBySmallID(id);
  return p.isPlayer() ? p.name() : "?";
};
const t0 = () => ("startTick" in game ? (game as { startTick: number }).startTick : 0) ?? 0;
function clock(tick: number): string {
  const s = Math.max(0, Math.floor((tick - t0()) / 10));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

let turn = 0;
const step = () => {
  runner.addTurn({ turnNumber: turn++, intents: [] });
  if (!runner.executeNextTick()) throw new Error("tick failed");
};
for (let i = 0; i < 60; i++) step();
game.endSpawnPhase();

const began = performance.now();
let slowest = 0;
const ticks = Number(arg.minutes) * 600;
const deadline = began + Number(arg.budget) * 1000;
let played = 0;
for (let i = 1; i <= ticks && winner === ""; i++) {
  if (performance.now() > deadline) break;
  played = i;
  const a = performance.now();
  step();
  slowest = Math.max(slowest, performance.now() - a);
  if (i % (Number(arg.every) * 600) === 0) report(i);
}
function report(i: number): void {
  const land = game.numLandTiles();
  const rows = game
    .players()
    .filter((p) => p.type() !== PlayerType.Bot)
    .sort((a, b) => b.numTilesOwned() - a.numTilesOwned());
  const claimed = game.players().reduce((n, p) => n + p.numTilesOwned(), 0);
  log(
    `\n== ${(i / 600).toFixed(1)} min, ${rows.length} nations, ${game.players().length - rows.length} tribes, ${Math.round((100 * claimed) / land)}% claimed`,
  );
  const standing = rows.filter((p) => p.numTilesOwned() > land * 0.01).length;
  log(`   ${standing} of them hold more than 1%`);
  for (const p of rows.slice(0, Number(arg.rows))) {
    const e = game.epoch()!.of(p)!;
    const lv = (t: UnitType) => p.unitsOwned(t);
    log(
      `${p.name().padEnd(11)} ${((100 * p.numTilesOwned()) / land).toFixed(1).padStart(5)}%  ${AGES[e.age].id.padEnd(11)} techs ${String(e.known.size).padStart(2)}  sci ${e.science.toFixed(1).padStart(5)}  cul ${e.culture.toFixed(1).padStart(4)}  doc ${e.doctrines.size}  gold/s ${String(Number(game.config().goldAdditionRate(p)) * 10).padStart(5)} trade/s ${String(Math.round(e.tradeRate / 1000)).padStart(4)}K  bank ${String(Math.round(Number(p.gold()) / 1000)).padStart(5)}K  troops ${String(Math.round(p.troops() / 10000)).padStart(4)}K  city ${lv(UnitType.City)} camp ${lv(UnitType.Campus)} mon ${lv(UnitType.Monument)} mkt ${lv(UnitType.Market)} port ${lv(UnitType.Port)} fact ${lv(UnitType.Factory)} fort ${lv(UnitType.DefensePost)} siege ${lv(UnitType.SiegeWorkshop)} air ${lv(UnitType.Airfield)} sam ${lv(UnitType.SAMLauncher)} silo ${lv(UnitType.MissileSilo)} wonders ${e.wonders.length}`,
    );
  }
}
if (played % (Number(arg.every) * 600) !== 0) report(played);
const ms = (performance.now() - began) / Math.max(1, turn - 60);
log(`\nages reached (first / median):`);
ageAt.forEach((list, age) => {
  if (list.length === 0) return;
  list.sort((a, b) => a - b);
  log(`  ${AGES[age].id.padEnd(11)} ${clock(list[0])} / ${clock(list[list.length >> 1])}  (${list.length})`);
});
if (arg.moments) log(`\n${moments.join("\n")}`);
log(`\n${winner === "" ? "no winner yet" : `won: ${winner} at ${clock(game.ticks())}`}; ${ms.toFixed(2)} ms a tick, slowest ${slowest.toFixed(0)} ms, map ${game.width()}x${game.height()} land ${game.numLandTiles()}`);
