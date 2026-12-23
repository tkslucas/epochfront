import {
  AGES,
  LAST_AGE,
  TECHS_TO_ADVANCE,
} from "@openfront/engine-api/epoch/Ages";
import { type CivId, civDef } from "@openfront/engine-api/epoch/Civs";
import {
  doctrineCost,
  doctrineDef,
  type DoctrineId,
  edictDef,
  GOLDEN_AGE_TICKS,
} from "@openfront/engine-api/epoch/Doctrines";
import { LANDMARKS } from "@openfront/engine-api/epoch/Landmarks";
import { addMods, type Mods } from "@openfront/engine-api/epoch/Mods";
import type {
  EpochPrivate,
  EpochPublic,
  Feature,
  Moment,
} from "@openfront/engine-api/epoch/State";
import {
  EUREKA_SHARE,
  researchPath,
  TECHS,
  techDef,
  type TechDef,
  type TechId,
} from "@openfront/engine-api/epoch/Techs";
import {
  wonderDef,
  type WonderId,
  WONDERS,
  WONDER_IDS,
} from "@openfront/engine-api/epoch/Wonders";
import {
  PlayerType,
  TerrainType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import type { EpochGameUpdate } from "@openfront/engine-api/game/GameUpdates";
import { techCost } from "@openfront/engine-lib/epoch/Rules";
import { colord } from "colord";
import { EpochView } from "../../view/EpochView";

const W = 360;
const H = 220;

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NATIONS: [CivId, string][] = [
  ["brazil", "#2f9e6e"],
  ["rome", "#b8434d"],
  ["egypt", "#d9b24a"],
  ["japan", "#d8d2c4"],
  ["mali", "#d0803a"],
  ["england", "#5a78c4"],
  ["persia", "#8b5cc0"],
  ["inca", "#4aa8a0"],
];

export class FakePlayer {
  tiles = 0;
  known = new Set<TechId>();
  wonders: WonderId[] = [];
  ageNow = 0;
  goldNow = 90_000;
  voyage = 0;
  edict: EpochPublic["edict"] = null;
  doctrines: DoctrineId[] = [];
  killed: string | null = null;
  attacks: { troops: number; attackerID: number }[] = [];

  constructor(
    private readonly world: FakeWorld,
    private readonly small: number,
    readonly civ: CivId | null,
    private readonly color: string,
    private readonly label: string,
  ) {}

  smallID = () => this.small;
  id = () => `p${this.small}`;
  clientID = () => (this.small === 1 ? "me" : null);
  name = () => this.label;
  displayName = () => this.label;
  isPlayer = () => true;
  isAlive = () => this.tiles > 0;
  isMe = () => this.small === 1;
  killedBy = () => this.killed;
  type = () =>
    this.small === 1
      ? PlayerType.Human
      : this.civ === null
        ? PlayerType.Bot
        : PlayerType.Nation;
  numTilesOwned = () => this.tiles;
  territoryColor = () => colord(this.color);
  borderColor = () => colord(this.color).darken(0.15);
  age = () => this.ageNow;
  gold = () => BigInt(Math.floor(this.goldNow));
  goldEarned = () => this.world.now * 260;
  tradeGold = () => this.world.now * 40;
  trainGold = () => 0;
  troops = () => Math.floor(6000 + this.tiles * 190);
  epoch = () => this.world.epoch.players.get(this.small);
  mod = (k: keyof Mods) => this.epoch()?.mods[k] ?? 0;
  incomingAttacks = () => this.attacks;
  outgoingAttacks = () => [];
  allies = () => [];
  isFriendly = () => false;
  hasSpawned = () => true;
  units = (...types: UnitType[]) =>
    this.world.units(...types).filter((u) => u.owner() === this);
  totalUnitLevels = (type: UnitType) => this.units(type).length;
  nameLocation = () => ({ x: W / 2, y: H / 2, size: 10 });

  mods(): Mods {
    const m: Mods = {};
    if (this.civ !== null) addMods(m, civDef(this.civ).mods ?? {});
    for (const t of this.known) addMods(m, techDef(t).mods ?? {});
    for (const d of this.doctrines) addMods(m, doctrineDef(d).mods ?? {});
    for (const w of this.wonders) addMods(m, wonderDef(w).mods);
    if (this.edict !== null) addMods(m, edictDef(this.edict.id).mods);
    return m;
  }

  public(): EpochPublic {
    return {
      player: this.small,
      civ: this.civ!,
      age: this.ageNow,
      score: Math.round(
        this.tiles / 60 + this.known.size * 4 + this.wonders.length * 25,
      ),
      techs: this.known.size,
      wonders: [...this.wonders],
      mods: this.mods(),
      edict: this.edict,
      voyage: this.voyage,
      reach: 1e6,
    };
  }
}

class FakeUnit {
  constructor(
    readonly world: FakeWorld,
    private readonly n: number,
    private readonly kind: UnitType,
    private readonly by: FakePlayer,
    private readonly at: number,
    private readonly which: number | null,
    public buildTicks: number,
  ) {
    this.born = world.now;
  }
  readonly born: number;
  id = () => this.n;
  type = () => this.kind;
  owner = () => this.by;
  tile = () => this.at;
  variant = () => this.which;
  createdAt = () => this.born;
  level = () => 1;
  isActive = () => true;
  isUnderConstruction = () => this.world.now < this.born + this.buildTicks;
}

/** Enough of a GameView to show every panel, with a history of its own. */
export class FakeWorld {
  now = 0;
  readonly epoch = new EpochView();
  readonly land = new Uint8Array(W * H);
  readonly owners = new Uint16Array(W * H);
  readonly list: FakePlayer[];
  private readonly all: FakeUnit[] = [];
  private readonly random = mulberry(11);
  private pending: Moment[] = [];
  private queue: TechId[] = [];
  private progress = new Map<TechId, number>();
  private eurekas = new Set<TechId>();
  points = 0;
  goldenAges = 0;
  private culture = 12;
  private bought = 0;
  spawning = false;
  over = false;

  constructor() {
    this.shape();
    this.list = NATIONS.map(
      ([civ, color], i) =>
        new FakePlayer(
          this,
          i + 1,
          civ,
          color,
          i === 0 ? "Lucas" : civDef(civ).name,
        ),
    );
    this.list.forEach((p, i) => this.settle(p, i));
    const features: Feature[] = LANDMARKS.slice(0, 3).map((l, i) => ({
      id: i,
      kind: "landmark",
      what: l.id,
      name: l.names[0],
      tile: this.someLand(),
      owner: 0,
      gone: false,
    }));
    this.flush({ features });
  }

  // ---- GameView ----

  width = () => W;
  height = () => H;
  x = (t: number) => t % W;
  y = (t: number) => Math.floor(t / W);
  ref = (x: number, y: number) => y * W + x;
  isLand = (t: number) => this.land[t] > 0;
  isImpassable = () => false;
  isValidCoord = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;
  terrainType = (t: number) =>
    this.land[t] > 2
      ? TerrainType.Mountain
      : this.land[t] > 1
        ? TerrainType.Highland
        : TerrainType.Plains;
  magnitude = (t: number) => (this.land[t] - 1) * 10;
  ownerID = (t: number) => this.owners[t];
  owner = (t: number) => this.playerBySmallID(this.owners[t]);
  numLandTiles = () => this.land.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);
  ticks = () => this.now;
  elapsedGameSeconds = () => this.now / 10;
  ticksSinceStart = () => this.now;
  inSpawnPhase = () => this.spawning;
  isCatchingUp = () => false;
  isPaused = () => false;
  gameOver = () => this.over;
  updatesSinceLastTick = () => null;
  myPlayer = () => this.list[0];
  players = () => this.list;
  playerViews = () => this.list;
  playerBySmallID = (id: number) =>
    id === 0 ? { isPlayer: () => false } : this.list[id - 1];
  config = () => ({
    maxTroops: (p: FakePlayer) => 9000 + p.tiles * 210,
    percentageTilesOwnedToWin: () => 65,
    gameConfig: () => ({ speed: "standard" }),
  });
  units = (...types: UnitType[]) =>
    this.all.filter((u) => types.length === 0 || types.includes(u.type()));
  unitStates = () => new Map(this.all.map((u) => [u.id(), u]));

  // ---- Making a world ----

  private shape(): void {
    const blobs = Array.from({ length: 26 }, () => ({
      x: W * (0.1 + 0.8 * this.random()),
      y: H * (0.12 + 0.76 * this.random()),
      r: 14 + 34 * this.random(),
    }));
    const wave = (x: number, y: number) =>
      Math.sin(x * 0.11 + Math.sin(y * 0.07) * 2) +
      Math.sin(y * 0.13 + Math.sin(x * 0.05) * 3) +
      0.6 * Math.sin((x + y) * 0.31) +
      0.5 * Math.sin((x - y) * 0.43);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let v = 0;
        for (const b of blobs) {
          v += Math.max(0, 1 - Math.hypot(x - b.x, y - b.y) / b.r);
        }
        const e = v + wave(x, y) * 0.07;
        this.land[y * W + x] = e > 1.5 ? 3 : e > 1 ? 2 : e > 0.3 ? 1 : 0;
      }
    }
  }

  someLand(): number {
    for (;;) {
      const t = Math.floor(this.random() * W * H);
      if (this.land[t] === 1) return t;
    }
  }

  private settle(p: FakePlayer, i: number): void {
    const cx = W * (0.18 + 0.21 * (i % 4));
    const cy = H * (i < 4 ? 0.34 : 0.68);
    let best = 0;
    let near = Infinity;
    for (let t = 0; t < W * H; t++) {
      const d = Math.hypot(this.x(t) - cx, this.y(t) - cy);
      if (this.land[t] > 0 && this.owners[t] === 0 && d < near) {
        near = d;
        best = t;
      }
    }
    for (let t = 0; t < W * H; t++) {
      const d = Math.hypot(this.x(t) - this.x(best), this.y(t) - this.y(best));
      if (d < 4 && this.land[t] > 0 && this.owners[t] === 0) this.take(t, p);
    }
  }

  private take(t: number, p: FakePlayer): void {
    const before = this.owners[t];
    if (before !== 0) this.list[before - 1].tiles--;
    this.owners[t] = p.smallID();
    p.tiles++;
    const lost = before === 0 ? null : this.list[before - 1];
    if (lost !== null && lost.tiles === 0) {
      lost.killed = p.id();
      this.tell({ kind: "conquest", player: p.smallID(), loser: before });
      if (lost.wonders.length > 0) {
        p.wonders.push(...lost.wonders);
        lost.wonders = [];
      }
    }
  }

  /** Borders move: the strong push the weak, in turns. */
  expand(tries = 5000, floor = 0): void {
    const force = this.list.map(
      (p, i) =>
        (i === 0 ? 1.25 : 0.8) +
        0.5 * Math.sin(this.now / 2100 + i * 1.7) +
        p.ageNow * 0.12,
    );
    const step = [1, -1, W, -W];
    for (let i = 0; i < tries; i++) {
      const t = Math.floor(this.random() * W * H);
      const by = this.owners[t];
      if (by === 0) continue;
      const n = t + step[Math.floor(this.random() * 4)];
      if (n < 0 || n >= W * H || this.land[n] === 0 || this.owners[n] === by) {
        if (this.random() < 0.004) this.sail(t, by);
        continue;
      }
      const held = this.owners[n];
      if (held !== 0 && this.list[held - 1].tiles <= floor) continue;
      const odds = held === 0 ? 0.5 : force[by - 1] - force[held - 1] + 0.12;
      if (this.random() < odds) this.take(n, this.list[by - 1]);
    }
  }

  private sail(from: number, by: number): void {
    const x = this.x(from) + Math.round((this.random() - 0.5) * 50);
    const y = this.y(from) + Math.round((this.random() - 0.5) * 50);
    if (!this.isValidCoord(x, y)) return;
    const t = this.ref(x, y);
    if (this.land[t] > 0 && this.owners[t] === 0)
      this.take(t, this.list[by - 1]);
  }

  // ---- Epoch ----

  tell(m: Moment): void {
    this.pending.push(m);
  }

  begin(p: FakePlayer, wonder: WonderId, seconds: number): void {
    const tile = this.someLand();
    this.all.push(
      new FakeUnit(
        this,
        this.all.length + 1,
        UnitType.Wonder,
        p,
        tile,
        WONDER_IDS.indexOf(wonder),
        seconds * 10,
      ),
    );
    this.tell({ kind: "wonder_started", player: p.smallID(), wonder, tile });
  }

  build(p: FakePlayer, wonder: WonderId): void {
    if (this.list.some((q) => q.wonders.includes(wonder))) return;
    p.wonders.push(wonder);
    this.tell({
      kind: "wonder_built",
      player: p.smallID(),
      wonder,
      tile: this.someLand(),
    });
  }

  learn(p: FakePlayer, id: TechId): void {
    if (p.known.has(id)) return;
    p.known.add(id);
    this.tell({ kind: "tech", player: p.smallID(), tech: id });
    if (p === this.list[0]) {
      this.queue = this.queue.filter((q) => q !== id);
      this.progress.delete(id);
    }
    const have = [...p.known].filter((t) => techDef(t).age === p.ageNow).length;
    if (p.ageNow < LAST_AGE && have >= TECHS_TO_ADVANCE) {
      const first = this.list.every((q) => q.ageNow <= p.ageNow);
      p.ageNow++;
      if (p === this.list[0]) this.goldenAges++;
      this.tell({ kind: "age", player: p.smallID(), age: p.ageNow, first });
    }
  }

  research(goal: TechId, append: boolean): void {
    const path = researchPath(goal, this.list[0].known);
    const rest = this.queue.filter((id) => !path.includes(id));
    this.queue = append ? [...rest, ...path] : [...path, ...rest];
  }

  adopt(id: DoctrineId): void {
    if (this.points < 1) return;
    this.points--;
    this.list[0].doctrines.push(id);
    this.tell({ kind: "doctrine", player: 1, doctrine: id });
  }

  callEdict(id: "conquest"): void {
    if (this.goldenAges < 1) return;
    this.goldenAges--;
    this.list[0].edict = { id, until: this.now + GOLDEN_AGE_TICKS };
    this.tell({ kind: "edict", player: 1, edict: id });
  }

  eureka(id: TechId): void {
    if (this.eurekas.has(id)) return;
    this.eurekas.add(id);
    const cost = this.cost(techDef(id));
    this.progress.set(id, (this.progress.get(id) ?? 0) + cost * EUREKA_SHARE);
    this.tell({ kind: "eureka", player: 1, tech: id });
  }

  private cost(def: TechDef): number {
    const others = this.list
      .slice(1)
      .filter((p) => p.known.has(def.id as TechId)).length;
    return techCost(def, "standard", others, 1);
  }

  science(): number {
    const me = this.list[0];
    return (4 + me.ageNow * 12) * (1 + (me.mods().science ?? 0));
  }

  second(): void {
    const me = this.list[0];
    me.goldNow += 1200 * (1 + me.ageNow);
    if (me.edict !== null && this.now >= me.edict.until) me.edict = null;
    this.culture += 0.6 + me.ageNow * 0.7;
    const price = doctrineCost(this.bought);
    if (this.culture >= price) {
      this.culture -= price;
      this.bought++;
      this.points++;
    }
    const id = this.queue.find(
      (q) =>
        techDef(q).age <= me.ageNow &&
        techDef(q).requires.every((r) => me.known.has(r as TechId)),
    );
    if (id === undefined) return;
    const have = (this.progress.get(id) ?? 0) + this.science();
    if (have >= this.cost(techDef(id))) this.learn(me, id);
    else this.progress.set(id, have);
  }

  own(): EpochPrivate {
    const me = this.list[0];
    const costs: EpochPrivate["costs"] = {};
    const eurekaProgress: EpochPrivate["eurekaProgress"] = {};
    for (const def of TECHS as readonly TechDef[]) {
      const id = def.id as TechId;
      if (me.known.has(id)) continue;
      costs[id] = this.cost(def);
      const { rule } = def.eureka;
      if (def.age <= me.ageNow + 1 && !this.eurekas.has(id)) {
        const n = "n" in rule ? rule.n : 1;
        eurekaProgress[id] = [Math.floor(n * 0.55), n];
      }
    }
    return {
      player: 1,
      known: [...me.known],
      eurekas: [...this.eurekas],
      queue: [...this.queue],
      progress: Object.fromEntries(this.progress),
      costs,
      eurekaProgress,
      science: this.science(),
      culture: 0.6 + me.ageNow * 0.7,
      goldRate: 1200,
      tradeRate: 0,
      cultureStored: this.culture,
      cultureNext: doctrineCost(this.bought),
      doctrines: [...me.doctrines],
      doctrinePoints: this.points,
      goldenAges: this.goldenAges,
      resources: {},
      heritageAt: null,
      adjacency: {},
    };
  }

  flush(extra: Partial<EpochGameUpdate> = {}): void {
    const moments = this.pending.map((m) => ({ ...m, tick: this.now }));
    this.pending = [];
    this.epoch.update(
      [
        {
          players: this.list.map((p) => p.public()),
          own: [this.own()],
          moments,
          ...extra,
        } as EpochGameUpdate,
      ],
      1,
    );
  }

  /** Everyone's history up to an age, played quickly. */
  live(ages: number, onStep: () => void): void {
    const perAge = 2400;
    for (let age = 0; age <= ages; age++) {
      const share = age === ages ? 0.55 : 1;
      const steps = Math.floor((perAge / 50) * share);
      for (let s = 0; s < steps; s++) {
        this.now += 50;
        this.expand(42000);
        this.list.forEach((p, i) => {
          if (p.tiles === 0) return;
          const pool = (TECHS as readonly TechDef[]).filter(
            (t) => t.age === p.ageNow && !p.known.has(t.id as TechId),
          );
          const pace = i === 0 ? 0.12 : 0.085 + 0.006 * ((i * 5) % 7);
          if (pool.length > 0 && this.random() < pace && p.ageNow <= ages) {
            const next = pool[0];
            if (i === 0 && this.random() < 0.6) this.eureka(next.id as TechId);
            this.learn(p, next.id as TechId);
          }
        });
        if (this.random() < 0.05) {
          const w = WONDERS.find(
            (d) =>
              d.age <= age && !this.list.some((p) => p.wonders.includes(d.id)),
          );
          const alive = this.list.filter((p) => p.tiles > 0);
          if (w !== undefined) {
            this.build(
              alive[Math.floor(this.random() ** 1.7 * alive.length)],
              w.id,
            );
          }
        }
        this.flush();
        onStep();
      }
    }
    this.goldenAges = Math.min(this.goldenAges, 1);
    this.points = 0;
  }

  static ages = AGES.length;
}
