import type { TileRef } from "../game/GameMap";
import type { Tick } from "../game/GameTypes";
import type { CivId } from "./Civs";
import type { EdictId } from "./GoldenAges";
import type { LandmarkId } from "./Landmarks";
import type { Mods } from "./Mods";
import type { ResourceId } from "./Resources";
import type { TechId } from "./Techs";
import type { WonderId } from "./Wonders";

/** What everyone can see of a player's progress. Sent when it changes. */
export interface EpochPublic {
  player: number; // smallID
  civ: CivId;
  age: number;
  techs: number;
  /** The ones they know that change a building (Structures `turns`). */
  turns: TechId[];
  wonders: WonderId[];
  /** Wonders whose effect is theirs now: held and not taken, or borrowed. */
  effects: WonderId[];
  /** Sum of every bonus, so shared rules give the same answer on the client. */
  mods: Mods;
  edict: { id: EdictId; until: Tick } | null;
  /** Per second, to the nearest whole. */
  science: number;
  /** Voyage stages finished. */
  voyage: number;
}

/** What only its owner needs. Sent for humans, twice a second. */
export interface EpochPrivate {
  player: number;
  known: TechId[];
  eurekas: TechId[];
  /** What is being researched, then what follows. */
  queue: TechId[];
  /** Science put into each unfinished tech that has any. */
  progress: Partial<Record<TechId, number>>;
  /** What each unfinished tech costs this player now. */
  costs: Partial<Record<TechId, number>>;
  /** Eureka progress as [done, of] where it can be counted. */
  eurekaProgress: Partial<Record<TechId, [number, number]>>;
  science: number; // per second
  /** Of that, before bonuses, what others teach. */
  taught: { allies: number; trade: number };
  goldRate: number; // per second, all of it
  tradeRate: number; // of that, from ships, trains and piracy
  /** When the golden age on offer is picked for them; null without one. */
  chooseBy: Tick | null;
  /** What they learn next if they don't choose, and when; null while learning. */
  learnNext: { tech: TechId; at: Tick } | null;
  /** Gold the next scout costs. */
  scoutPrice: number;
  /** smallIDs of the countries, and the wonders, a visit to pays this age. */
  visits: { countries: number[]; wonders: WonderId[] };
  resources: Partial<Record<ResourceId, number>>;
  /** Of the wonders they hold, those they built: only these count for heritage. */
  raised: WonderId[];
  /** Heritage victory: tick it lands at, while they hold enough of those. */
  heritageAt: Tick | null;
  /** Unit id of each district, and its adjacency bonus. */
  adjacency: Record<number, number>;
}

export type FeatureKind = "village" | "resource" | "landmark";

/** Something on the map that isn't a unit. */
export interface Feature {
  id: number;
  kind: FeatureKind;
  /** Resource or landmark; empty for a village. */
  what: ResourceId | LandmarkId | "";
  name: string;
  tile: TileRef;
  /** smallID of whoever holds the tile, 0 for nobody. */
  owner: number;
  /** A village that has been reached. */
  gone: boolean;
}

export type VillageReward = "gold" | "troops" | "science" | "eureka" | "map";

export type SpyJob = "gold" | "science" | "off" | "wonder";

/** What a scout is to do at one building. */
export interface ScoutTask {
  unit: number;
  tile: TileRef;
  /** smallID of whose building it is. */
  owner: number;
  /** Stand watch over one's own, look around, or do something to a rival's. */
  job: SpyJob | "guard" | "visit";
  /** When they are done there; null on the way. A guard stays. */
  hides: Tick | null;
  /** Gold or science on the way home; null before that. */
  loot: number | null;
}

/** Someone sent to look around. Where they are follows from the time. */
export interface Scout {
  id: number;
  player: number;
  path: TileRef[];
  from: Tick;
  /** How many times as fast as others they walk. */
  pace: number;
  /** When they reach the end of the path, to choose another. */
  until: Tick;
  /** When their time is up. */
  ends: Tick;
  task: ScoutTask | null;
}

/** The effect of a wonder in someone else's hands. */
export interface Loan {
  wonder: WonderId;
  /** smallID of who has it. */
  player: number;
  until: Tick;
  /** Its owner goes without. */
  taken: boolean;
}

/** A line of fire on the ground, from end to end. */
export interface Fire {
  a: TileRef;
  b: TileRef;
  radius: number;
  until: Tick;
}

/** Things worth telling: feed, banners, sounds, and the final chronicle. */
export type Moment =
  | { kind: "age"; player: number; age: number; first: boolean }
  | { kind: "tech"; player: number; tech: TechId }
  | { kind: "eureka"; player: number; tech: TechId }
  | { kind: "edict"; player: number; edict: EdictId }
  | {
      kind: "village";
      player: number;
      tile: TileRef;
      reward: VillageReward;
      amount: number;
      tech?: TechId;
    }
  | {
      kind: "landmark";
      player: number;
      tile: TileRef;
      landmark: LandmarkId;
      name: string;
    }
  | { kind: "wonder_started"; player: number; wonder: WonderId; tile: TileRef }
  | { kind: "wonder_built"; player: number; wonder: WonderId; tile: TileRef }
  | {
      kind: "wonder_lost"; // someone else finished it first
      player: number;
      wonder: WonderId;
      refund: number;
    }
  | {
      kind: "wonder_taken";
      player: number;
      from: number;
      wonder: WonderId;
      tile: TileRef;
    }
  | { kind: "wonder_fallen"; player: number; wonder: WonderId; tile: TileRef }
  | { kind: "conquest"; player: number; loser: number }
  | {
      kind: "spy_stole";
      player: number;
      victim: number;
      what: "gold" | "science";
      amount: number;
      tile: TileRef;
    }
  | {
      kind: "spy_off";
      player: number;
      victim: number;
      unit: string;
      tile: TileRef;
    }
  | {
      kind: "visit";
      player: number;
      host: number;
      science: number;
      tile: TileRef;
    }
  | {
      kind: "loan";
      player: number;
      owner: number;
      wonder: WonderId;
      taken: boolean;
      tile: TileRef;
    }
  | {
      kind: "hit";
      player: number;
      victim: number;
      /** Which of the WEAPONS. */
      weapon: number;
      /** How many of theirs it destroyed or set back. */
      buildings: number;
      tile: TileRef;
    }
  | { kind: "spy_caught"; player: number; by: number; tile: TileRef }
  | { kind: "voyage"; player: number; stage: number; tile: TileRef }
  | { kind: "voyage_countdown"; player: number; at: Tick; tile: TileRef }
  | { kind: "voyage_failed"; player: number }
  | { kind: "heritage_countdown"; player: number; at: Tick }
  | { kind: "heritage_failed"; player: number }
  | { kind: "takeover"; player: number; name: string }
  | { kind: "abandoned"; player: number; name: string };

export type VictoryKind = "conquest" | "voyage" | "heritage";

export interface EpochUpdate {
  players?: EpochPublic[];
  own?: EpochPrivate[];
  /** Whole features: new ones, or ones whose owner or state changed. */
  features?: Feature[];
  moments?: (Moment & { tick: Tick })[];
  /** Scouts whose way changed. */
  scouts?: Scout[];
  /** Buildings a scout just switched off. */
  off?: [unit: number, until: Tick][];
  /** All of them, when any changed. */
  loans?: Loan[];
  fires?: Fire[];
  /** Buildings a scout just robbed, which none can rob until then. */
  guarded?: [unit: number, until: Tick][];
  victory?: { player: number; how: VictoryKind };
  /** Good places to start, sent once at the beginning. */
  starts?: TileRef[];
}
