import { type CivId, civDef } from "@openfront/engine-api/epoch/Civs";
import { type EdictId, edictDef } from "@openfront/engine-api/epoch/GoldenAges";
import {
  addMods,
  type ModKey,
  type Mods,
} from "@openfront/engine-api/epoch/Mods";
import { pathDef } from "@openfront/engine-api/epoch/Paths";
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
  /** Shots that hit a rival. */
  hits: number;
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
  /** What the shared rules ask of someone's technologies. */
  readonly knows = { includes: (id: TechId): boolean => this.known.has(id) };
  /** Science earned with nothing to research. */
  banked = 0;

  /** Golden ages not begun yet. */
  goldenAges = 0;
  /** When the next one is picked for the player, once on offer. */
  chooseBy: Tick | null = null;
  /** When a tech is picked for the player, with nothing to learn. */
  learnBy: Tick | null = null;
  scoutsSent = 0;
  edict: { id: EdictId; until: Tick } | null = null;

  deeds: Deeds = {
    villages: 0,
    conquests: 0,
    nations: 0,
    landmarks: 0,
    hits: 0,
    attacked: false,
    bombed: false,
  };

  /** When a scout last robbed them, until they do something about it. */
  robbedAt: Tick | null = null;
  heritageAt: Tick | null = null;
  voyageAt: Tick | null = null;

  // Refreshed every second by EpochSystem.
  mods: Mods = {};
  resources = new Map<ResourceId, number>();
  wonders: WonderId[] = [];
  /** Those whose effect is theirs: held and not taken, or borrowed. */
  effects: WonderId[] = [];
  /** Those they built themselves. */
  raised: WonderId[] = [];
  adjacency = new Map<number, number>();
  science = 0;
  /** From commerce and resources, per second. */
  goldFlat = 0;
  /** From ships, trains and piracy, per second over the last half minute. */
  tradeRate = 0;
  /** The same, in the second under way. */
  tradeNow = 0;
  /** Of that rate, what was traded with other civilizations. */
  abroadRate = 0;
  abroadNow = 0;
  /** Science a second that others teach, before bonuses. */
  taught = { allies: 0, trade: 0 };
  voyage = 0;

  /** Something others can see changed. */
  changed = true;

  private fixed: Mods | null = null;

  constructor(public readonly civ: CivId) {
    this.known.add(pathDef(civDef(civ).path).tech as TechId);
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
      goldenAges: this.goldenAges,
      chooseBy: this.chooseBy,
      learnBy: this.learnBy,
      scoutsSent: this.scoutsSent,
      edict: this.edict === null ? null : { ...this.edict },
      deeds: { ...this.deeds },
      robbedAt: this.robbedAt,
      heritageAt: this.heritageAt,
      voyageAt: this.voyageAt,
      mods: { ...this.mods },
      resources: [...this.resources],
      wonders: [...this.wonders],
      effects: [...this.effects],
      raised: [...this.raised],
      adjacency: [...this.adjacency],
      science: this.science,
      goldFlat: this.goldFlat,
      tradeRate: this.tradeRate,
      tradeNow: this.tradeNow,
      abroadRate: this.abroadRate,
      abroadNow: this.abroadNow,
      taught: { ...this.taught },
      voyage: this.voyage,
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
    e.goldenAges = s.goldenAges;
    e.chooseBy = s.chooseBy;
    e.learnBy = s.learnBy;
    e.scoutsSent = s.scoutsSent;
    e.edict = s.edict;
    e.deeds = s.deeds;
    e.robbedAt = s.robbedAt;
    e.heritageAt = s.heritageAt;
    e.voyageAt = s.voyageAt;
    e.mods = s.mods;
    e.resources = new Map(s.resources);
    e.wonders = s.wonders;
    e.effects = s.effects;
    e.raised = s.raised;
    e.adjacency = new Map(s.adjacency);
    e.science = s.science;
    e.goldFlat = s.goldFlat;
    e.tradeRate = s.tradeRate;
    e.tradeNow = s.tradeNow;
    e.abroadRate = s.abroadRate;
    e.abroadNow = s.abroadNow;
    e.taught = s.taught;
    e.voyage = s.voyage;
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
    return sum + this.goldenAges * 611953;
  }

  /** Bonuses that only change with a tech. */
  fixedMods(): Mods {
    if (this.fixed === null) {
      this.fixed = {};
      addMods(this.fixed, pathDef(civDef(this.civ).path).mods);
      for (const id of this.known) addMods(this.fixed, techDef(id).mods ?? {});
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

  canResearch(tech: TechDef): boolean {
    return (
      tech.age <= this.age &&
      !this.known.has(tech.id as TechId) &&
      tech.requires.every((r) => this.known.has(r as TechId))
    );
  }

  /** What to learn when nobody says: this age first, its path's, the quickest. */
  next(costOf: (tech: TechDef) => number): TechDef | null {
    const { path } = civDef(this.civ);
    const left = (t: TechDef) =>
      costOf(t) - (this.progress.get(t.id as TechId) ?? 0);
    const [best] = (TECHS as readonly TechDef[])
      .filter((t) => this.canResearch(t))
      .sort(
        (a, b) =>
          b.age - a.age ||
          Number(b.path === path) - Number(a.path === path) ||
          left(a) - left(b),
      );
    return best ?? null;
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
