import { PLAYER_CIVS } from "@openfront/engine-api/epoch/Civs";
import {
  CustomGameMap,
  Difficulty,
  GameMapSize,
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
} from "@openfront/engine-api/Schemas";
import { zb, ZbContext } from "@openfront/zbin";
import { z } from "zod";
import { REAL_MAPS, type Twist, TWIST_IDS } from "./RoomDefaults";

export * from "./RoomDefaults";

/*
 * What the client and a room say to each other. Frames are zbin, so both
 * sides must come from the same build: the socket URL carries BUILD and the
 * room refuses any other.
 */

export const RoomSettingsSchema = z.object({
  /** "generated" plays on `world`. */
  map: z.enum(["generated", ...REAL_MAPS]),
  world: WorldConfigSchema,
  nations: zb.uint({ max: 60 }),
  tribes: zb.uint({ max: 200 }),
  difficulty: z.enum(Difficulty),
  speed: z.enum(GAME_SPEEDS),
  twists: z.enum(TWIST_IDS).array().max(TWIST_IDS.length),
});
export type RoomSettings = z.infer<typeof RoomSettingsSchema>;

/** Share of the land that wins by conquest, in tenths of a percent. */
const CONQUEST_TENTHS = 650;

export function toGameConfig(s: RoomSettings, type: GameType): GameConfig {
  const has = (twist: Twist) => s.twists.includes(twist);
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
    infiniteGold: has("endless_gold"),
    infiniteTroops: has("endless_troops"),
    instantBuild: has("instant"),
    randomSpawn: has("random"),
    disableAlliances: has("no_alliances"),
    goldMultiplier: has("double_gold") ? 2 : 1,
    startingGold: has("rich") ? 1_000_000 : 60_000,
    winThresholdTenths: CONQUEST_TENTHS,
    epoch: { speed: s.speed, fog: !has("revealed") },
  };
}

export const MemberSchema = z.object({
  clientID: ID,
  username: z.string(),
  civ: z.enum(PLAYER_CIVS).nullable(),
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

export const ClientFrameSchema = zb.compile(
  zb.discriminatedUnion("type", [
    // First frame of every connection, first or not: the token says who.
    z.object({
      type: z.literal("join"),
      token: z.uuid(),
      username: JoinUsernameSchema,
      civ: z.enum(PLAYER_CIVS).nullable(),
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
    z.object({ type: z.literal("civ"), civ: z.enum(PLAYER_CIVS).nullable() }),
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
