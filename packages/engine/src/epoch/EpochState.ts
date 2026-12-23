import { CIV_IDS } from "@openfront/engine-api/epoch/Civs";
import { EDICT_IDS } from "@openfront/engine-api/epoch/GoldenAges";
import { LANDMARK_IDS } from "@openfront/engine-api/epoch/Landmarks";
import { MOD_KEYS } from "@openfront/engine-api/epoch/Mods";
import { RESOURCE_IDS } from "@openfront/engine-api/epoch/Resources";
import { TECH_IDS } from "@openfront/engine-api/epoch/Techs";
import { WONDER_IDS } from "@openfront/engine-api/epoch/Wonders";
import { GAME_SPEEDS } from "@openfront/engine-api/Schemas";
import {
  zFinite,
  zInt,
  zRandom,
  zRef,
} from "@openfront/engine-lib/snapshot/SnapshotType";
import { z } from "zod";

const Tech = z.enum(TECH_IDS);

export const PlayerEpochSchema = z.object({
  id: zInt(),
  civ: z.enum(CIV_IDS),
  age: zInt(),
  known: Tech.array(),
  eurekas: Tech.array(),
  progress: z.tuple([Tech, zFinite()]).array(),
  queue: Tech.array(),
  banked: zFinite(),
  goldenAges: zInt(),
  chooseBy: zInt().nullable(),
  learnBy: zInt().nullable(),
  scoutsSent: zInt(),
  edict: z.object({ id: z.enum(EDICT_IDS), until: zInt() }).nullable(),
  deeds: z.object({
    villages: zInt(),
    conquests: zInt(),
    nations: zInt(),
    landmarks: zInt(),
    hits: zInt(),
    attacked: z.boolean(),
    bombed: z.boolean(),
  }),
  robbedAt: zInt().nullable(),
  heritageAt: zInt().nullable(),
  voyageAt: zInt().nullable(),
  mods: z.partialRecord(z.enum(MOD_KEYS), zFinite()),
  resources: z.tuple([z.enum(RESOURCE_IDS), zInt()]).array(),
  wonders: z.enum(WONDER_IDS).array(),
  effects: z.enum(WONDER_IDS).array(),
  raised: z.enum(WONDER_IDS).array(),
  adjacency: z.tuple([zInt(), zFinite()]).array(),
  science: zFinite(),
  goldFlat: zFinite(),
  tradeRate: zFinite(),
  tradeNow: zFinite(),
  abroadRate: zFinite(),
  abroadNow: zFinite(),
  taught: z.object({ allies: zFinite(), trade: zFinite() }),
  voyage: zInt(),
  changed: z.boolean(),
});
export type PlayerEpochState = z.infer<typeof PlayerEpochSchema>;

export const EpochStateSchema = z.object({
  started: z.boolean(),
  announced: z.boolean(),
  speed: z.enum(GAME_SPEEDS),
  random: zRandom(),
  starts: zInt().array(),
  features: z
    .object({
      id: zInt(),
      kind: z.enum(["village", "resource", "landmark"]),
      what: z.union([
        z.enum(RESOURCE_IDS),
        z.enum(LANDMARK_IDS),
        z.literal(""),
      ]),
      name: z.string(),
      tile: zInt(),
      owner: zInt(),
      gone: z.boolean(),
    })
    .array(),
  moved: zInt().array(),
  found: z.tuple([zInt(), zInt().array()]).array(),
  /** Which, the building, who holds it and who built it. */
  built: z.tuple([z.enum(WONDER_IDS), zRef(), zInt(), zInt()]).array(),
  holders: z.tuple([Tech, zInt()]).array(),
  adjacencyAt: z.tuple([zInt(), zInt()]).array(),
  left: z.tuple([z.string(), zInt()]).array(),
  scouts: z
    .object({
      id: zInt(),
      player: zInt(),
      path: zInt().array(),
      from: zInt(),
      pace: zInt(),
      until: zInt(),
      ends: zInt(),
      task: z
        .object({
          unit: zInt(),
          tile: zInt(),
          owner: zInt(),
          job: z.enum(["gold", "science", "off", "wonder", "guard", "visit"]),
          hides: zInt().nullable(),
          loot: zInt().nullable(),
        })
        .nullable(),
      trail: zInt().array(),
    })
    .array(),
  errands: z.object({
    guarded: z.tuple([zInt(), zInt()]).array(),
    off: z.tuple([zInt(), zInt()]).array(),
    loans: z
      .object({
        wonder: z.enum(WONDER_IDS),
        player: zInt(),
        until: zInt(),
        taken: z.boolean(),
      })
      .array(),
    visits: z.tuple([zInt(), z.string(), zInt()]).array(),
  }),
  fires: z
    .object({ a: zInt(), b: zInt(), radius: zFinite(), until: zInt() })
    .array(),
  players: PlayerEpochSchema.array(),
});
export type EpochState = z.infer<typeof EpochStateSchema>;
