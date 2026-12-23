import { type CivId, civDef } from "@openfront/engine-api/epoch/Civs";
import {
  type DoctrineFlag,
  type DoctrineId,
  doctrineDef,
  type EdictId,
  edictDef,
} from "@openfront/engine-api/epoch/Doctrines";
import {
  addMods,
  type ModKey,
  type Mods,
} from "@openfront/engine-api/epoch/Mods";
import type { ResourceId } from "@openfront/engine-api/epoch/Resources";
import {
  TECHS,
  type TechDef,
  techDef,
  type TechId,
} from "@openfront/engine-api/epoch/Techs";
import type { WonderId } from "@openfront/engine-api/epoch/Wonders";
import type { Tick } from "@openfront/engine-api/game/GameTypes";
import type { PlayerEpochState } from "./EpochState";

/** What one civilization has done so far, counted for eurekas. */
export interface Deeds {
  villages: number;
  conquests: number;
  nations: number;
  landmarks: number;
  attacked: boolean;
  bombed: boolean;
}

/** A civilization's progress. Rules live in EpochSystem; this only holds it. */
export class PlayerEpoch {
  age = 0;
  known = new Set<TechId>();
  eurekas = new Set<TechId>();
  progress = new Map<TechId, number>();
  queue: TechId[] = [];
  /** Science earned with nothing to research. */
  banked = 0;

  cultureStored = 0;
  /** Doctrine points bought with culture so far; sets the next one's price. */
  pointsBought = 0;
  doctrinePoints = 0;
  doctrines = new Set<DoctrineId>();

  goldenAges = 0;
  edict: { id: EdictId; until: Tick } | null = null;

  deeds: Deeds = {
    villages: 0,
    conquests: 0,
    nations: 0,
    landmarks: 0,
    attacked: false,
    bombed: false,
  };

  heritageAt: Tick | null = null;
  voyageAt: Tick | null = null;

  // Refreshed every second by EpochSystem.
  mods: Mods = {};
  resources = new Map<ResourceId, number>();
  wonders: WonderId[] = [];
  adjacency = new Map<number, number>();
  science = 0;
  culture = 0;
  /** From markets, resources and interest, per second. */
  goldFlat = 0;
  /** From ships, trains and piracy, per second over the last half minute. */
  tradeRate = 0;
  /** The same, in the second under way. */
  tradeNow = 0;
  score = 0;
  voyage = 0;
  reach = 0;

  /** Something others can see changed. */
  changed = true;

  private fixed: Mods | null = null;

  constructor(public readonly civ: CivId) {
    const { tech } = civDef(civ);
    if (tech !== undefined) this.known.add(tech);
  }

  save(id: number): PlayerEpochState {
    return {
      id,
      civ: this.civ,
      age: this.age,
      known: [...this.known],
      eurekas: [...this.eurekas],
      progress: [...this.progress],
      queue: [...this.queue],
      banked: this.banked,
      cultureStored: this.cultureStored,
      pointsBought: this.pointsBought,
      doctrinePoints: this.doctrinePoints,
      doctrines: [...this.doctrines],
      goldenAges: this.goldenAges,
      edict: this.edict === null ? null : { ...this.edict },
      deeds: { ...this.deeds },
      heritageAt: this.heritageAt,
      voyageAt: this.voyageAt,
      mods: { ...this.mods },
      resources: [...this.resources],
      wonders: [...this.wonders],
      adjacency: [...this.adjacency],
      science: this.science,
      culture: this.culture,
      goldFlat: this.goldFlat,
      tradeRate: this.tradeRate,
      tradeNow: this.tradeNow,
      score: this.score,
      voyage: this.voyage,
      reach: this.reach,
      changed: this.changed,
    };
  }

  static load(s: PlayerEpochState): PlayerEpoch {
    const e = new PlayerEpoch(s.civ);
    e.age = s.age;
    e.known = new Set(s.known);
    e.eurekas = new Set(s.eurekas);
    e.progress = new Map(s.progress);
    e.queue = s.queue;
    e.banked = s.banked;
    e.cultureStored = s.cultureStored;
    e.pointsBought = s.pointsBought;
    e.doctrinePoints = s.doctrinePoints;
    e.doctrines = new Set(s.doctrines);
    e.goldenAges = s.goldenAges;
    e.edict = s.edict;
    e.deeds = s.deeds;
    e.heritageAt = s.heritageAt;
    e.voyageAt = s.voyageAt;
    e.mods = s.mods;
    e.resources = new Map(s.resources);
    e.wonders = s.wonders;
    e.adjacency = new Map(s.adjacency);
    e.science = s.science;
    e.culture = s.culture;
    e.goldFlat = s.goldFlat;
    e.tradeRate = s.tradeRate;
    e.tradeNow = s.tradeNow;
    e.score = s.score;
    e.voyage = s.voyage;
    e.reach = s.reach;
    e.changed = s.changed;
    return e;
  }

  mod(key: ModKey): number {
    return this.mods[key] ?? 0;
  }

  /** Part of the player's hash, so research can't drift unnoticed. */
  hash(): number {
    let sum = this.age * 7919 + this.known.size * 104729;
    for (const p of this.progress.values()) sum += Math.floor(p * 16);
    return (
      sum +
      Math.floor(this.cultureStored * 16) +
      this.doctrinePoints * 31 +
      this.doctrines.size * 1299709 +
      this.goldenAges * 611953
    );
  }

  /** Bonuses that only change with a tech or a doctrine. */
  fixedMods(): Mods {
    if (this.fixed === null) {
      this.fixed = {};
      addMods(this.fixed, civDef(this.civ).mods ?? {});
      for (const id of this.known) addMods(this.fixed, techDef(id).mods ?? {});
      for (const id of this.doctrines) {
        addMods(this.fixed, doctrineDef(id).mods ?? {});
      }
    }
    return { ...this.fixed };
  }

  forgetFixedMods(): void {
    this.fixed = null;
    this.changed = true;
  }

  edictMods(): Mods {
    return this.edict === null ? {} : edictDef(this.edict.id).mods;
  }

  hasFlag(flag: DoctrineFlag): boolean {
    for (const id of this.doctrines) {
      if (doctrineDef(id).flag === flag) return true;
    }
    return false;
  }

  canResearch(tech: TechDef): boolean {
    return (
      tech.age <= this.age &&
      !this.known.has(tech.id as TechId) &&
      tech.requires.every((r) => this.known.has(r as TechId))
    );
  }

  techsOfAge(age: number): number {
    let n = 0;
    for (const id of this.known) if (techDef(id).age === age) n++;
    return n;
  }

  /**
   * What science goes into now: the first queued tech that can be researched,
   * else the least that still leads to a queued one's age.
   */
  current(costOf: (tech: TechDef) => number): TechDef | null {
    for (const id of this.queue) {
      const def = techDef(id);
      if (this.canResearch(def)) return def;
    }
    if (this.queue.length === 0) return null;
    let best: TechDef | null = null;
    let left = Infinity;
    for (const def of TECHS as readonly TechDef[]) {
      if (!this.canResearch(def)) continue;
      const need = costOf(def) - (this.progress.get(def.id as TechId) ?? 0);
      if (need < left) {
        best = def;
        left = need;
      }
    }
    return best;
  }
}
