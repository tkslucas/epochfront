import { CIV_IDS } from "@openfront/engine-api/epoch/Civs";
import {
  CustomGameMap,
  Difficulty,
  GameMapSize,
  GameMapType,
  GameMode,
  GameType,
} from "@openfront/engine-api/game/GameTypes";
import {
  AllPlayersStatsSchema,
  CLIENT_ID_MAPPING,
  GAME_SPEEDS,
  type GameConfig,
  GameStartInfoSchema,
  ID,
  IntentSchema,
  JoinUsernameSchema,
  TurnSchema,
  WinnerSchema,
  WorldConfigSchema,
  type WorldSize,
} from "@openfront/engine-api/Schemas";
import { zb, ZbContext } from "@openfront/zbin";
import { z } from "zod";

/*
 * What the client and a room say to each other. Frames are zbin, so both
 * sides must come from the same build: the socket URL carries BUILD and the
 * room refuses any other.
 */

/** Real-world maps on offer, besides generated worlds. */
export const REAL_MAPS = [
  GameMapType.World,
  GameMapType.EuropeClassic,
  GameMapType.Pangaea,
  GameMapType.Asia,
  GameMapType.SouthAmerica,
  GameMapType.Africa,
  GameMapType.NorthAmerica,
  GameMapType.Caribbean,
  GameMapType.Japan,
  GameMapType.Britannia,
  GameMapType.MareNostrum,
  GameMapType.Mena,
  GameMapType.Australia,
  GameMapType.FourIslands,
  GameMapType.Aegean,
  GameMapType.RioDeJaneiro,
] as const;

export const RoomSettingsSchema = z.object({
  /** "generated" plays on `world`. */
  map: z.enum(["generated", ...REAL_MAPS]),
  world: WorldConfigSchema,
  nations: zb.uint({ max: 60 }),
  tribes: zb.uint({ max: 200 }),
  difficulty: z.enum(Difficulty),
  speed: z.enum(GAME_SPEEDS),
  fog: z.boolean(),
});
export type RoomSettings = z.infer<typeof RoomSettingsSchema>;

/** Rivals and tribes that suit each world size. */
export const WORLD_CROWD: Record<WorldSize, { nations: number; tribes: number }> =
  {
    duel: { nations: 3, tribes: 8 },
    small: { nations: 7, tribes: 16 },
    standard: { nations: 13, tribes: 30 },
    large: { nations: 22, tribes: 55 },
  };

export function defaultRoomSettings(seed: number): RoomSettings {
  return {
    map: "generated",
    world: { seed, kind: "continents", size: "small" },
    ...WORLD_CROWD.small,
    difficulty: Difficulty.Medium,
    speed: "standard",
    fog: true,
  };
}

/** Share of the land that wins by conquest, in tenths of a percent. */
const CONQUEST_TENTHS = 650;

export function toGameConfig(s: RoomSettings, type: GameType): GameConfig {
  return {
    gameMap: s.map === "generated" ? CustomGameMap : s.map,
    world: s.map === "generated" ? s.world : undefined,
    gameMapSize: GameMapSize.Normal,
    gameType: type,
    gameMode: GameMode.FFA,
    difficulty: s.difficulty,
    nations: s.nations === 0 ? "disabled" : s.nations,
    bots: s.tribes,
    donateGold: true,
    donateTroops: true,
    infiniteGold: false,
    infiniteTroops: false,
    instantBuild: false,
    randomSpawn: false,
    startingGold: 60_000,
    winThresholdTenths: CONQUEST_TENTHS,
    epoch: { speed: s.speed, fog: s.fog },
  };
}

export const MemberSchema = z.object({
  clientID: ID,
  username: z.string(),
  civ: z.enum(CIV_IDS).nullable(),
  connected: z.boolean(),
});
export type Member = z.infer<typeof MemberSchema>;

export const RoomInfoSchema = z.object({
  id: ID,
  name: z.string().max(40),
  /** Listed on the home page, starts by itself. */
  open: z.boolean(),
  phase: z.enum(["lobby", "playing", "over"]),
  host: ID.nullable(),
  settings: RoomSettingsSchema,
  members: MemberSchema.array(),
  /** Milliseconds until it starts, when it is counting down. */
  startsIn: zb.uint().nullable(),
  /** Seconds since it started. */
  elapsed: zb.uint(),
});
export type RoomInfo = z.infer<typeof RoomInfoSchema>;

/** Close codes the client acts on; anything else is a dropped connection. */
export const RoomClose = {
  /** Another build: reload to get this one. */
  Version: 4001,
  Full: 4002,
  Bad: 4003,
  /** The same player joined from another tab. */
  Replaced: 4004,
  Over: 4005,
} as const;

export const ClientFrameSchema = zb.compile(
  zb.discriminatedUnion("type", [
    // First frame of every connection, first or not: the token says who.
    z.object({
      type: z.literal("join"),
      token: z.uuid(),
      username: JoinUsernameSchema,
      civ: z.enum(CIV_IDS).nullable(),
      /** Turns already held, when reconnecting. */
      have: zb.uint(),
    }),
    z.object({ type: z.literal("intent"), intent: IntentSchema }),
    z.object({
      type: z.literal("hash"),
      turn: zb.uint(),
      hash: zb.float(),
    }),
    z.object({ type: z.literal("ping"), at: zb.uint() }),
    // Lobby only.
    z.object({ type: z.literal("civ"), civ: z.enum(CIV_IDS).nullable() }),
    // Host only, lobby only.
    z.object({ type: z.literal("settings"), settings: RoomSettingsSchema }),
    z.object({ type: z.literal("begin") }),
    z.object({
      type: z.literal("winner"),
      winner: WinnerSchema,
      stats: AllPlayersStatsSchema,
    }),
  ]),
);
export type ClientFrame = z.infer<typeof ClientFrameSchema>;

export const ServerFrameSchema = zb.compile(
  zb.discriminatedUnion("type", [
    z.object({ type: z.literal("lobby"), you: ID, room: RoomInfoSchema }),
    z.object({
      type: z.literal("start"),
      you: ID,
      info: GameStartInfoSchema,
      /** From the first turn the client lacks. */
      turns: TurnSchema.array(),
    }),
    z.object({ type: z.literal("turn"), turn: TurnSchema }),
    z.object({ type: z.literal("pong"), at: zb.uint() }),
    z.object({
      type: z.literal("desync"),
      turn: zb.uint(),
      yours: zb.float(),
      theirs: zb.float(),
    }),
  ]),
);
export type ServerFrame = z.infer<typeof ServerFrameSchema>;

/** Player ids cost a byte once the roster is known; see zbin's README. */
export function wireContext(
  players: ReadonlyArray<{ clientID: string }>,
): ZbContext {
  const ctx = new ZbContext();
  ctx.mapping(CLIENT_ID_MAPPING);
  for (const p of players) ctx.assign(CLIENT_ID_MAPPING, p.clientID);
  return ctx;
}

// The start frame seeds the receiver's context, so it is sent without one.
export function encodeServerFrame(
  frame: ServerFrame,
  ctx?: ZbContext,
): Uint8Array<ArrayBuffer> {
  return ServerFrameSchema.serialize(
    frame,
    frame.type === "start" ? undefined : ctx,
  );
}
export const decodeServerFrame = (
  bytes: Uint8Array,
  ctx?: ZbContext,
): ServerFrame => ServerFrameSchema.parseBytes(bytes, ctx);

export const encodeClientFrame = (
  frame: ClientFrame,
  ctx?: ZbContext,
): Uint8Array<ArrayBuffer> => ClientFrameSchema.serialize(frame, ctx);
export const decodeClientFrame = (
  bytes: Uint8Array,
  ctx?: ZbContext,
): ClientFrame => ClientFrameSchema.parseBytes(bytes, ctx);
