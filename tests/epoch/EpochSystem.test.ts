import type { CivId } from "@openfront/engine-api/epoch/Civs";
import { GOLDEN_CHOICE_TICKS } from "@openfront/engine-api/epoch/GoldenAges";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import type { Moment } from "@openfront/engine-api/epoch/State";
import {
  LEARN_CHOICE_TICKS,
  TECHS,
  type TechId,
} from "@openfront/engine-api/epoch/Techs";
import {
  WONDER_COST,
  type WonderDef,
  type WonderId,
  WONDERS,
} from "@openfront/engine-api/epoch/Wonders";
import {
  Difficulty,
  type PlayerID,
  PlayerInfo,
  PlayerType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { GameUpdateType } from "@openfront/engine-api/game/GameUpdates";
import {
  alliesTeach,
  ALLY_SCIENCE,
  BASE_SCIENCE,
  CITY_SCIENCE,
  cornered,
  HOME_GROUND,
  techCost,
} from "@openfront/engine-lib/epoch/Rules";
import { scoutPrice } from "@openfront/engine-lib/epoch/Scouts";
import { PseudoRandom } from "@openfront/engine-lib/PseudoRandom";
import { EngineConfig } from "@openfront/engine/configuration/EngineConfig";
import {
  EpochExecution,
  WonderExecution,
} from "@openfront/engine/epoch/EpochExecutions";
import {
  EpochSystem,
  type PlacedFeature,
} from "@openfront/engine/epoch/EpochSystem";
import { AllianceRequestExecution } from "@openfront/engine/execution/alliance/AllianceRequestExecution";
import { AttackExecution } from "@openfront/engine/execution/AttackExecution";
import { ConstructionExecution } from "@openfront/engine/execution/ConstructionExecution";
import { SAMLauncherExecution } from "@openfront/engine/execution/SAMLauncherExecution";
import { SpawnExecution } from "@openfront/engine/execution/SpawnExecution";
import { UpgradeStructureExecution } from "@openfront/engine/execution/UpgradeStructureExecution";
import type { Game, Player } from "@openfront/engine/game/Game";
import { snapshotGame } from "@openfront/engine/snapshot/GameSnapshot";
import { setup } from "../util/Setup";
import { diffSnapshots, roundTrip } from "../util/Snapshot";

const info = (id: string, type = PlayerType.Human) =>
  new PlayerInfo(id, type, type === PlayerType.Human ? id : null, id);

interface World {
  game: Game;
  epoch: EpochSystem;
  a: Player;
  b: Player;
  moments: Moment[];
  run(ticks: number): void;
}

async function world(
  civs: [CivId, CivId] = ["rome", "greece"],
  placed: (game: Game) => PlacedFeature[] = () => [],
): Promise<World> {
  const infos = [info("alpha"), info("bravo")];
  const game = await setup(
    "big_plains",
    { epoch: { speed: "standard" }, difficulty: Difficulty.Medium },
    infos,
    undefined,
    // The real rules: the default test config stubs combat.
    EngineConfig,
  );
  const epoch = new EpochSystem(
    game,
    new Map<PlayerID, CivId>([
      ["alpha", civs[0]],
      ["bravo", civs[1]],
    ]),
    placed(game),
    [],
    new PseudoRandom(1),
    "standard",
  );
  game.setEpoch(epoch);
  game.addExecution(
    new EpochExecution(epoch),
    new SpawnExecution("game_id", infos[0], game.ref(50, 50)),
    new SpawnExecution("game_id", infos[1], game.ref(140, 140)),
  );
  const moments: Moment[] = [];
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      const u = game.executeNextTick();
      for (const e of u[GameUpdateType.Epoch])
        moments.push(...(e.moments ?? []));
    }
  };
  run(3);
  const a = game.player("alpha");
  const b = game.player("bravo");
  return { game, epoch, a, b, moments, run };
}

/** Gives a player a block of land around their start. */
function grant(game: Game, p: Player, x0: number, y0: number, size: number) {
  for (let x = x0; x < x0 + size; x++) {
    for (let y = y0; y < y0 + size; y++) {
      const t = game.ref(x, y);
      if (game.isLand(t) && !game.hasOwner(t)) p.conquer(t);
    }
  }
}

function teach(w: World, p: Player, ...techs: TechId[]) {
  const e = w.epoch.of(p)!;
  for (const id of techs) e.known.add(id);
  e.forgetFixedMods();
}

/** Leaves only the last touch of a tech to do. */
function nearly(w: World, p: Player, id: TechId) {
  const tech = TECHS.find((t) => t.id === id)!;
  w.epoch.of(p)!.progress.set(id, techCost(tech, "standard", 0, 0) - 0.1);
}

describe("research", () => {
  test("a goal pulls in what it needs, in order", async () => {
    const w = await world();
    w.epoch.research(w.a, "compass", "first");
    expect(w.epoch.of(w.a)!.queue).toEqual(["boats", "commerce", "compass"]);
  });

  test("a tech leaves the queue with what needs it", async () => {
    const w = await world();
    const e = w.epoch.of(w.a)!;
    w.epoch.research(w.a, "compass", "first");
    w.epoch.research(w.a, "boats", "out");
    expect(e.queue).toEqual(["commerce"]);
    w.epoch.research(w.a, "compass", "last");
    w.epoch.research(w.a, "compass", "out");
    expect(e.queue).toEqual(["boats", "commerce"]);
  });

  test("science finishes techs, which unlock buildings", async () => {
    const w = await world();
    w.a.addGold(1_000_000n);
    grant(w.game, w.a, 40, 40, 30);
    const at = w.game.ref(55, 55);
    expect(w.a.canBuild(UnitType.City, at)).not.toBe(false);
    expect(w.a.canBuild(UnitType.Factory, at)).toBe(false);
    w.epoch.research(w.a, "commerce", "first");
    nearly(w, w.a, "commerce");
    w.run(30);
    expect(w.epoch.of(w.a)!.known.has("commerce")).toBe(true);
    expect(w.a.canBuild(UnitType.Factory, at)).not.toBe(false);
    expect(w.moments).toContainEqual(
      expect.objectContaining({ kind: "tech", tech: "commerce" }),
    );
  });

  test("allies and trade abroad teach those with philosophers", async () => {
    const w = await world(["rome", "rome"]);
    grant(w.game, w.b, 90, 20, 80);
    w.b.buildUnit(UnitType.City, w.game.ref(120, 50), {});
    const e = w.epoch.of(w.a)!;
    w.run(20);
    const alone = e.science;
    w.game.addExecution(new AllianceRequestExecution(w.a, w.b.id()));
    w.run(2);
    w.game.addExecution(new AllianceRequestExecution(w.b, w.a.id()));
    w.run(20);
    expect(w.a.isAlliedWith(w.b)).toBe(true);
    expect(e.science).toBeCloseTo(alone);
    teach(w, w.a, "printing_press");
    w.run(20);
    expect(e.taught.allies).toBeCloseTo(
      (BASE_SCIENCE + CITY_SCIENCE) * ALLY_SCIENCE,
    );
    expect(e.taught.trade).toBe(0);
    expect(alliesTeach([10], ["saint_basils"])).toBe(alliesTeach([10]) * 2);
    for (let i = 0; i < 10; i++) {
      w.epoch.tradedAbroad(w.a, w.b, 10_000n);
      w.run(10);
    }
    expect(e.taught.trade).toBeGreaterThan(2);
    expect(e.science).toBeGreaterThan(alone + 2);
    // Bravo has nobody to make sense of it.
    expect(w.epoch.of(w.b)!.taught).toEqual({ allies: 0, trade: 0 });
  });

  test("two techs of an age lead to the next, with a golden age", async () => {
    const w = await world();
    const e = w.epoch.of(w.a)!;
    // Forts came with Rome.
    expect([...e.known]).toEqual(["forts"]);
    w.epoch.research(w.a, "boats", "last");
    nearly(w, w.a, "boats");
    w.run(100);
    expect(e.age).toBe(1);
    expect(e.goldenAges).toBe(1);
    w.epoch.callEdict(w.a, "invention");
    expect(e.goldenAges).toBe(0);
    expect(e.mod("science")).toBeGreaterThanOrEqual(0.75);
    w.run(760);
    expect(e.edict).toBeNull();
  });

  test("a golden age nobody picks follows the path, one at a time", async () => {
    const w = await world(["britain", "greece"]);
    const e = w.epoch.of(w.a)!;
    e.goldenAges = 2;
    w.run(20);
    expect(e.chooseBy).not.toBeNull();
    expect(e.edict).toBeNull();
    w.run(GOLDEN_CHOICE_TICKS);
    expect(e.edict?.id).toBe("fortune");
    expect(e.chooseBy).toBeNull();
    expect(e.goldenAges).toBe(1);
    // The next is on offer only once this one ends.
    w.run(700);
    expect(e.chooseBy).toBeNull();
    w.run(70);
    expect(e.edict).toBeNull();
    expect(e.chooseBy).not.toBeNull();
    const left = e.goldenAges;
    w.epoch.callEdict(w.a, "conquest");
    expect(e.edict).toMatchObject({ id: "conquest" });
    expect(e.goldenAges).toBe(left - 1);
  });

  test("with nothing to learn, a tech starts by itself in the end", async () => {
    const w = await world(["britain", "greece"]);
    const e = w.epoch.of(w.a)!;
    w.run(20);
    expect(e.learnBy).not.toBeNull();
    expect(e.queue).toEqual([]);
    // Choosing stops the clock, and emptying the queue starts it again.
    w.epoch.research(w.a, "boats", "first");
    w.run(10);
    expect(e.learnBy).toBeNull();
    w.epoch.research(w.a, "boats", "out");
    w.run(LEARN_CHOICE_TICKS - 20);
    expect(e.queue).toEqual([]);
    w.run(40);
    expect(e.queue).toHaveLength(1);
    // Later ages start with the path's own.
    e.queue = [];
    e.age = 1;
    teach(w, w.a, "forts", "boats");
    w.run(LEARN_CHOICE_TICKS + 20);
    const [id] = e.queue;
    expect(id).toBe("harbor");
  });

  test("a tech is out of reach until its age", async () => {
    const w = await world();
    const e = w.epoch.of(w.a)!;
    const catapult = TECHS.find((t) => t.id === "catapult")!;
    teach(w, w.a, "commerce");
    expect(e.canResearch(catapult)).toBe(false);
    e.age = 1;
    expect(e.canResearch(catapult)).toBe(true);
  });

  test("eurekas pay part of a tech", async () => {
    const w = await world(["britain", "greece"]);
    w.run(20);
    w.epoch.conquered(w.a, w.b);
    w.run(20);
    const e = w.epoch.of(w.a)!;
    expect(e.eurekas.has("forts")).toBe(true);
    expect(e.progress.get("forts")).toBeGreaterThan(10);
  });
});

describe("the map", () => {
  const near = (game: Game): PlacedFeature[] => [
    { kind: "village", what: "", name: "Oakford", tile: game.ref(60, 50) },
    { kind: "resource", what: "iron", name: "Iron", tile: game.ref(62, 52) },
    { kind: "resource", what: "gems", name: "Gems", tile: game.ref(64, 52) },
    {
      kind: "landmark",
      what: "volcano",
      name: "Mount Ember",
      tile: game.ref(66, 54),
    },
  ];

  test("villages pay once, landmarks are found, luxuries count", async () => {
    const w = await world(undefined, near);
    grant(w.game, w.a, 50, 45, 20);
    w.run(20);
    const e = w.epoch.of(w.a)!;
    expect(e.deeds.villages).toBe(1);
    expect(e.deeds.landmarks).toBe(1);
    expect(w.a.mod("troopCap")).toBeCloseTo(0.03);
    expect(w.a.mod("defense")).toBeCloseTo(0.1 + 0.05);
    w.run(50);
    expect(e.deeds.villages).toBe(1);
  });

  test("strategic resources do nothing until their tech", async () => {
    const w = await world(["britain", "greece"], near);
    grant(w.game, w.a, 50, 45, 20);
    w.run(20);
    // The volcano gives its own bonus from the start.
    const before = w.a.mod("attack");
    teach(w, w.a, "forts");
    w.run(20);
    expect(w.a.mod("attack") - before).toBeCloseTo(0.06);
  });
});

describe("scouts", () => {
  const village = (game: Game, x: number, y: number): PlacedFeature => ({
    kind: "village",
    what: "",
    name: "Ur",
    tile: game.ref(x, y),
  });

  test("each costs gold, and collects what it passes", async () => {
    const w = await world(["rome", "greece"], (game) => [
      village(game, 90, 52),
      village(game, 60, 120),
      {
        kind: "landmark",
        what: "volcano",
        name: "Etna",
        tile: game.ref(120, 50),
      },
    ]);
    w.a.addGold(20_000n);
    const gold = w.a.gold();
    expect(w.epoch.priceOfScout(w.a)).toBe(20_000);
    w.epoch.sendScout(w.a, w.game.ref(130, 50));
    expect(w.epoch.scoutsOf(w.a)).toBe(1);
    expect(w.a.gold()).toBe(gold - 20_000n);
    w.run(100);
    expect(w.epoch.allFeatures()[0].gone).toBe(true);
    w.run(1200);
    expect(w.epoch.scoutsOf(w.a)).toBe(0);
    // The second village it found by itself.
    expect(w.epoch.of(w.a)!.deeds).toMatchObject({ villages: 2, landmarks: 1 });
    expect(w.epoch.of(w.b)!.deeds).toMatchObject({ villages: 0, landmarks: 0 });
  });

  test("each has two minutes, wherever it goes, and wanders to what it sees", async () => {
    const w = await world(["rome", "greece"], (game) => [
      village(game, 115, 70),
    ]);
    grant(w.game, w.a, 0, 0, 80);
    w.a.addGold(20_000n);
    w.epoch.sendScout(w.a, w.game.ref(90, 50));
    w.run(1190);
    expect(w.epoch.scoutsOf(w.a)).toBe(1);
    expect(w.epoch.of(w.a)!.deeds.villages).toBe(1);
    w.run(20);
    expect(w.epoch.scoutsOf(w.a)).toBe(0);
  });

  test("one already out can be sent elsewhere, by its own people", async () => {
    const w = await world(["rome", "greece"], (game) => [
      village(game, 80, 130),
    ]);
    w.a.addGold(20_000n);
    w.epoch.sendScout(w.a, w.game.ref(150, 50));
    w.run(43);
    const id = 1000 + w.a.smallID();
    w.epoch.sendScout(w.b, w.game.ref(80, 130), id);
    w.epoch.sendScout(w.a, w.game.ref(80, 130), id);
    expect(w.epoch.scoutsOf(w.a)).toBe(1);
    expect(w.epoch.of(w.a)!.scoutsSent).toBe(1);
    w.run(150);
    expect(w.epoch.of(w.a)!.deeds.villages).toBe(1);
  });

  test("a game saved while one is out goes on the same", async () => {
    const w = await world(["rome", "greece"], (game) => [
      village(game, 90, 52),
    ]);
    w.a.addGold(20_000n);
    w.epoch.sendScout(w.a, w.game.ref(130, 50));
    w.run(20);
    const { bytes, restored, again } = await roundTrip(w.game, "big_plains");
    expect(diffSnapshots(bytes, again)).toEqual([]);
    for (let i = 0; i < 100; i++) {
      w.game.executeNextTick();
      restored.executeNextTick();
    }
    const [a, b] = [snapshotGame(w.game), snapshotGame(restored)];
    expect(diffSnapshots(a, b)).toEqual([]);
    expect(w.epoch.allFeatures()[0].gone).toBe(true);
    expect(restored.epoch()!.allFeatures()[0].gone).toBe(true);
  });

  test("as many as they pay for, each dearer, and none for nonsense", async () => {
    const w = await world();
    w.a.addGold(20_000n);
    w.epoch.sendScout(w.a, 0.5);
    w.epoch.sendScout(w.a, -4);
    expect(w.epoch.scoutsOf(w.a)).toBe(0);
    w.epoch.sendScout(w.a, w.game.ref(120, 50));
    w.a.removeGold(w.a.gold());
    w.epoch.sendScout(w.a, w.game.ref(50, 120));
    expect(w.epoch.scoutsOf(w.a)).toBe(1);
    w.a.addGold(90_000n);
    w.epoch.sendScout(w.a, w.game.ref(50, 120));
    expect(w.epoch.scoutsOf(w.a)).toBe(2);
    // 20K, and half of it more for the one already out.
    expect(w.a.gold()).toBe(60_000n);
    w.epoch.sendScout(w.a, w.game.ref(10, 10));
    expect(w.epoch.scoutsOf(w.a)).toBe(3);
    expect(w.a.gold()).toBe(20_000n);
    w.epoch.sendScout(w.a, w.game.ref(100, 100));
    expect(w.epoch.scoutsOf(w.a)).toBe(3);
    // Cheaper again once they are gone.
    expect(w.epoch.priceOfScout(w.a)).toBe(50_000);
    w.run(1210);
    expect(w.epoch.scoutsOf(w.a)).toBe(0);
    const { age } = w.epoch.of(w.a)!;
    expect(w.epoch.priceOfScout(w.a)).toBe(scoutPrice(age, 0));
  });
});

describe("errands", () => {
  /** Two neighbors in an age, and what the second one built. */
  const rivals = async (
    age: number,
    ...built: [UnitType, number, number][]
  ) => {
    const w = await world();
    grant(w.game, w.a, 20, 20, 70);
    grant(w.game, w.b, 90, 20, 80);
    w.epoch.of(w.a)!.age = age;
    w.a.addGold(10_000_000n);
    w.b.addGold(1_000_000n);
    const units = built.map(([type, x, y]) =>
      w.b.buildUnit(type as UnitType.Factory, w.game.ref(x, y), {}),
    );
    const send = (x: number, y: number, by = w.a) =>
      w.epoch.sendScout(by, w.game.ref(x, y));
    const told = (kind: Moment["kind"]) =>
      w.moments.filter((m) => m.kind === kind);
    /** Runs until it happens, or for a minute. */
    const until = (kind: Moment["kind"], n = 1) => {
      for (let i = 0; i < 600 && told(kind).length < n; i++) w.run(1);
      return told(kind);
    };
    return { ...w, w, units, send, told, until };
  };
  /** A finished wonder of someone's. */
  const raise = (w: World, p: Player, id: WonderId, x: number, y: number) => {
    const unit = p.buildUnit(UnitType.Wonder, w.game.ref(x, y), {
      wonder: id,
      buildTicks: 1,
    });
    w.epoch.wonderBuilt(unit, id);
    return unit;
  };

  test("a visit pays science, once an age, and more in the next", async () => {
    const { w, a, b, send, told, until } = await rivals(0, [
      UnitType.City,
      110,
      50,
    ]);
    send(110, 50);
    const [first] = until("visit") as { science: number; host: number }[];
    expect(first.host).toBe(b.smallID());
    expect(first.science).toBeGreaterThan(0);
    // The scout goes on, and nothing was taken.
    expect(w.epoch.scoutsOf(a)).toBe(1);
    expect(told("spy_stole")).toHaveLength(0);
    send(110, 50);
    w.run(300);
    expect(told("visit")).toHaveLength(1);
    w.epoch.of(a)!.age = 1;
    send(110, 50);
    const [, next] = until("visit", 2) as { science: number }[];
    expect(next.science).toBeGreaterThan(first.science);
  });

  test("a visitor borrows what a wonder does; its owner keeps it", async () => {
    const { w, a, b, send, until } = await rivals(0);
    raise(w, b, "stonehenge", 110, 50);
    w.run(20);
    expect(b.mod("scienceFlat")).toBe(2);
    send(110, 50);
    expect(until("loan")).toEqual([
      expect.objectContaining({ wonder: "stonehenge", taken: false }),
    ]);
    w.run(20);
    expect(a.mod("scienceFlat")).toBe(2);
    expect(b.mod("scienceFlat")).toBe(2);
    expect(w.epoch.of(a)!.wonders).toEqual([]);
    w.run(1200);
    expect(a.mod("scienceFlat")).toBe(0);
  });

  test("from the modern age a rival's is taken, and safe for a while after", async () => {
    const { w, a, b, send, told, until } = await rivals(3);
    const unit = raise(w, b, "stonehenge", 110, 50);
    w.run(20);
    send(110, 50);
    expect(until("loan")[0]).toMatchObject({ taken: true });
    w.run(20);
    expect(a.mod("scienceFlat")).toBe(2);
    expect(b.mod("scienceFlat")).toBe(0);
    expect(w.epoch.of(b)!.wonders).toEqual(["stonehenge"]);
    w.run(1200);
    expect(a.mod("scienceFlat")).toBe(0);
    expect(b.mod("scienceFlat")).toBe(2);
    expect(w.epoch.errands.theft(a, unit)).toBeNull();
    w.run(1200);
    expect(w.epoch.errands.theft(a, unit)).toBe("wonder");
    expect(told("loan")).toHaveLength(1);
  });

  test("gold from commerce counts once they are home", async () => {
    const { w, a, b, send, told, until } = await rivals(3, [
      UnitType.Factory,
      120,
      50,
    ]);
    expect(w.epoch.priceOfScout(a)).toBe(160_000);
    // Near enough means the building.
    send(126, 54);
    w.run(120);
    expect(told("spy_stole")).toHaveLength(0);
    const [stolen] = until("spy_stole");
    expect(stolen).toMatchObject({ victim: b.smallID(), what: "gold" });
    expect((stolen as { amount: number }).amount).toBeGreaterThan(80_000);
    // A look around comes with it.
    expect(told("visit")).toHaveLength(1);
    w.run(10);
    expect(w.epoch.scoutsOf(a)).toBe(0);
  });

  test("science from a city goes to what is being learned", async () => {
    const { w, a, b, send, until } = await rivals(3, [UnitType.City, 110, 50]);
    w.epoch.research(a, "boats", "first");
    w.epoch.of(b)!.science = 5;
    send(110, 50);
    expect(until("spy_stole")).toEqual([
      expect.objectContaining({ what: "science" }),
    ]);
  });

  test("a fort is off for 20 seconds; batteries only from the last age", async () => {
    const { w, a, units, send, until } = await rivals(
      3,
      [UnitType.DefensePost, 110, 50],
      [UnitType.SAMLauncher, 110, 80],
    );
    const [fort, battery] = units;
    expect(w.epoch.errands.theft(a, battery)).toBeNull();
    w.epoch.of(a)!.age = 4;
    expect(w.epoch.errands.theft(a, battery)).toBe("off");
    send(110, 50);
    until("spy_off");
    expect(w.epoch.isOff(fort)).toBe(true);
    w.run(190);
    expect(w.epoch.isOff(fort)).toBe(true);
    w.run(15);
    expect(w.epoch.isOff(fort)).toBe(false);
  });

  test("only a guard catches them, from the nearest town, for two minutes", async () => {
    const { w, a, b, send, told, until } = await rivals(
      3,
      [UnitType.Factory, 120, 50],
      [UnitType.DefensePost, 122, 58],
      [UnitType.City, 140, 60],
    );
    send(120, 50, b);
    w.run(150);
    send(120, 50);
    expect(until("spy_caught")).toEqual([
      expect.objectContaining({ player: a.smallID(), by: b.smallID() }),
    ]);
    w.run(10);
    expect(told("spy_stole")).toHaveLength(0);
    expect(w.epoch.scoutsOf(a)).toBe(0);
    expect(w.epoch.scoutsOf(b)).toBe(1);
    // Once they have gone home, forts stop nobody.
    w.run(1200);
    expect(w.epoch.scoutsOf(b)).toBe(0);
    send(120, 50);
    expect(until("spy_stole")).toHaveLength(1);
  });

  test("allies are never robbed, nor who holds the Forbidden City", async () => {
    const { w, a, b, units } = await rivals(3, [UnitType.Factory, 110, 50]);
    const theft = () => w.epoch.errands.theft(a, units[0]);
    expect(theft()).toBe("gold");
    raise(w, b, "forbidden_city", 130, 80);
    w.run(20);
    expect(theft()).toBeNull();
    const own = await rivals(3, [UnitType.Factory, 110, 50]);
    own.a.createAllianceRequest(own.b)!.accept();
    expect(own.w.epoch.errands.theft(own.a, own.units[0])).toBeNull();
    own.send(110, 50);
    expect(own.until("visit")).toHaveLength(1);
    own.w.run(400);
    expect(own.told("spy_stole")).toHaveLength(0);
  });

  test("the Eiffel Tower's people get there in half the time", async () => {
    const time = async (tower: boolean) => {
      const { w, a, send, until } = await rivals(0, [UnitType.City, 150, 50]);
      if (tower) raise(w, a, "eiffel_tower", 40, 40);
      w.run(20);
      const start = w.game.ticks();
      send(150, 50);
      until("visit");
      return w.game.ticks() - start;
    };
    const [slow, fast] = [await time(false), await time(true)];
    expect(fast).toBeLessThan(slow * 0.7);
  });

  test("a game saved in the middle of it all goes on the same", async () => {
    const { w, b, send, until } = await rivals(
      3,
      [UnitType.Factory, 110, 40],
      [UnitType.DefensePost, 110, 80],
      [UnitType.City, 140, 60],
    );
    raise(w, b, "stonehenge", 150, 40);
    send(110, 80);
    send(150, 40);
    send(110, 40, b);
    until("loan");
    send(110, 40);
    w.run(10);
    const { bytes, restored, again } = await roundTrip(w.game, "big_plains");
    expect(diffSnapshots(bytes, again)).toEqual([]);
    for (let i = 0; i < 250; i++) {
      w.game.executeNextTick();
      restored.executeNextTick();
    }
    const [x, y] = [snapshotGame(w.game), snapshotGame(restored)];
    expect(diffSnapshots(x, y)).toEqual([]);
  });
});

describe("aimed weapons", () => {
  const front = async (...known: TechId[]) => {
    const w = await world();
    grant(w.game, w.a, 20, 20, 70);
    grant(w.game, w.b, 90, 20, 100);
    teach(w, w.a, "commerce", "catapult", ...known);
    w.run(80);
    w.a.addGold(50_000_000n);
    w.a.setTroops(300_000);
    w.b.setTroops(300_000);
    w.a.buildUnit(UnitType.MissileSilo, w.game.ref(80, 60), {});
    const fire = (x: number, y: number) =>
      w.game.addExecution(
        new ConstructionExecution(w.a, UnitType.AtomBomb, w.game.ref(x, y)),
      );
    const city = w.b.buildUnit(UnitType.City, w.game.ref(120, 60), {});
    city.increaseLevel();
    const fort = w.b.buildUnit(UnitType.DefensePost, w.game.ref(124, 60), {});
    return { ...w, w, fire, city, fort };
  };

  test("a stone breaks forts and leaves towns and land alone", async () => {
    const { w, fire, city, fort, moments } = await front();
    const land = w.b.numTilesOwned();
    fire(122, 60);
    let worst = 1;
    for (let i = 0; i < 30; i++) {
      const troops = w.b.troops();
      w.run(1);
      worst = Math.min(worst, w.b.troops() / troops);
    }
    expect(fort.isActive()).toBe(false);
    expect(city.level()).toBe(2);
    expect(w.b.numTilesOwned()).toBe(land);
    expect(worst).toBeLessThan(0.98);
    expect(worst).toBeGreaterThan(0.94);
    expect(moments).toContainEqual(
      expect.objectContaining({ kind: "hit", weapon: 0, buildings: 1 }),
    );
    expect(w.epoch.of(w.a)!.deeds.hits).toBe(1);
  });

  test("each reaches farther than the last", async () => {
    const can = (w: World, x: number) =>
      w.a.canBuild(UnitType.AtomBomb, w.game.ref(x, 60)) !== false;
    const { w } = await front();
    expect(can(w, 150)).toBe(true);
    expect(can(w, 170)).toBe(false);
    teach(w, w.a, "cannon");
    expect(can(w, 185)).toBe(true);
  });

  test("a cannonball costs a town a level", async () => {
    const { w, fire, city, fort } = await front("cannon");
    fire(122, 60);
    w.run(30);
    expect(fort.isActive()).toBe(false);
    expect(city.level()).toBe(1);
  });

  test("a line of fire stops an attack until it is out", async () => {
    const { w, fire } = await front("cannon", "firebomb");
    fire(100, 60);
    w.run(8);
    // Along the way they flew, and as wide as it is long is not.
    expect(w.epoch.burning(w.game.ref(130, 60))).toBe(true);
    expect(w.epoch.burning(w.game.ref(100, 75))).toBe(false);
    const inFire = () => w.game.ownerID(w.game.ref(95, 60));
    w.game.addExecution(new AttackExecution(250_000, w.a, w.b.id()));
    w.run(60);
    expect(w.a.outgoingAttacks()).toHaveLength(1);
    expect(inFire()).toBe(w.b.smallID());
    w.run(60);
    expect(w.epoch.burning(w.game.ref(130, 60))).toBe(false);
    w.a.setTroops(600_000);
    w.game.addExecution(new AttackExecution(500_000, w.a, w.b.id()));
    w.run(80);
    expect(inFire()).toBe(w.a.smallID());
  });

  test("a launcher that is switched off throws nothing", async () => {
    const { w } = await front();
    const spot = w.game.ref(120, 60);
    expect(w.a.canBuild(UnitType.AtomBomb, spot)).not.toBe(false);
    w.epoch.of(w.b)!.age = 3;
    w.b.addGold(1_000_000n);
    w.epoch.sendScout(w.b, w.game.ref(80, 60));
    for (let i = 0; i < 400 && !w.epoch.errands.anyOff(); i++) w.run(1);
    expect(w.epoch.errands.anyOff()).toBe(true);
    expect(w.a.canBuild(UnitType.AtomBomb, spot)).toBe(false);
  });

  test("batteries shoot planes down, but not stones", async () => {
    const landed = async (...known: TechId[]) => {
      const { w, fire, moments } = await front(...known);
      w.game.addExecution(
        new SAMLauncherExecution(
          w.b,
          null,
          w.b.buildUnit(UnitType.SAMLauncher, w.game.ref(140, 60), {}),
        ),
      );
      w.run(5);
      fire(145, 62);
      w.run(60);
      return moments.some((m) => m.kind === "hit");
    };
    expect(await landed()).toBe(true);
    expect(await landed("cannon", "firebomb")).toBe(false);
  });

  test("a game saved with a shot in the air and a fire goes on the same", async () => {
    const { w, fire } = await front("cannon", "firebomb");
    fire(100, 60);
    w.run(12);
    fire(160, 60);
    w.run(100);
    fire(170, 70);
    w.run(4);
    const { bytes, restored, again } = await roundTrip(w.game, "big_plains");
    expect(diffSnapshots(bytes, again)).toEqual([]);
    for (let i = 0; i < 150; i++) {
      w.game.executeNextTick();
      restored.executeNextTick();
    }
    expect(diffSnapshots(snapshotGame(w.game), snapshotGame(restored))).toEqual(
      [],
    );
  });
});

describe("wonders", () => {
  test("each does one thing", () => {
    for (const w of WONDERS as readonly WonderDef[]) {
      const does = [...describeMods(w.mods), ...(w.effect ? [w.effect] : [])];
      expect(does, w.name).toHaveLength(1);
    }
  });

  test("only the first to finish keeps it; the other is refunded", async () => {
    const w = await world();
    grant(w.game, w.a, 40, 40, 30);
    grant(w.game, w.b, 130, 130, 30);
    for (const p of [w.a, w.b]) {
      teach(w, p, "commerce");
      p.addGold(500_000n);
    }
    w.game.addExecution(
      new WonderExecution(w.a, "great_pyramid", w.game.ref(55, 55)),
    );
    w.run(30);
    w.game.addExecution(
      new WonderExecution(w.b, "great_pyramid", w.game.ref(145, 145)),
    );
    w.run(30);
    const before = w.b.gold();
    expect(w.epoch.siteOf(w.b)).not.toBeNull();
    w.run(560);
    expect(w.epoch.of(w.a)!.wonders).toEqual(["great_pyramid"]);
    expect(w.b.units(UnitType.Wonder)).toHaveLength(0);
    expect(w.b.gold() - before).toBeGreaterThanOrEqual(220_000n);
    expect(w.a.mod("buildCost")).toBeCloseTo(0.15);
  });

  test("two of them stand well apart", async () => {
    const w = await world();
    grant(w.game, w.a, 20, 20, 110);
    teach(w, w.a, ...TECHS.map((t) => t.id));
    w.a.addGold(50_000_000n);
    const first = w.game.ref(70, 70);
    w.a.buildUnit(UnitType.Wonder, first, {
      wonder: "stonehenge",
      buildTicks: 1,
    });
    const near = w.game.ref(88, 70);
    const spot = w.a.canBuild(UnitType.Wonder, near);
    expect(spot).not.toBe(false);
    expect(
      Math.sqrt(w.game.euclideanDistSquared(first, spot as number)),
    ).toBeGreaterThanOrEqual(24);
    expect(w.a.canBuild(UnitType.City, near)).toBe(near);
  });

  test("six of one's own, held for three minutes, win the game", async () => {
    const w = await world();
    grant(w.game, w.a, 20, 20, 110);
    teach(w, w.a, ...TECHS.map((t) => t.id));
    const ids = [
      "stonehenge",
      "great_pyramid",
      "great_library",
      "colosseum",
      "great_wall",
      "angkor_wat",
    ] as const;
    for (const [i, id] of ids.entries()) {
      w.a.addGold(5_000_000n);
      w.game.addExecution(
        new WonderExecution(
          w.a,
          id,
          w.game.ref(28 + (i % 4) * 27, 40 + (i >> 2) * 30),
        ),
      );
      w.run(680);
    }
    const of = (p: Player) => w.epoch.of(p)!;
    expect(of(w.a).raised).toHaveLength(6);
    expect(of(w.a).heritageAt).not.toBeNull();
    // Whoever takes one has its bonus, but it isn't their own work.
    const last = w.a.units(UnitType.Wonder).at(-1)!;
    // Joined to their own land, or it falls back to those around it.
    const way: number[] = [];
    for (let x = w.game.x(last.tile()); x < 140; x++)
      way.push(w.game.ref(x, w.game.y(last.tile())));
    for (let y = w.game.y(last.tile()); y < 140; y++)
      way.push(w.game.ref(140, y));
    for (const t of way) w.b.conquer(t);
    w.run(20);
    expect(of(w.b).wonders).toHaveLength(1);
    expect(of(w.b).raised).toHaveLength(0);
    // Nor does it make their own first one dearer.
    expect(w.epoch.wonderCost(w.b, "big_ben")).toBe(WONDER_COST[3]);
    expect(w.epoch.wonderCost(w.a, "big_ben")).toBe(WONDER_COST[3] * 3);
    expect(of(w.a).heritageAt).toBeNull();
    for (const t of way) w.a.conquer(t);
    w.run(20);
    expect(of(w.a).raised).toHaveLength(6);
    expect(w.game.getWinner()).toBeNull();
    w.run(1850);
    expect(w.game.getWinner()).toBe(w.a);
  });
});

describe("the star voyage", () => {
  test("three stages and a countdown win; losing the port stops it", async () => {
    const w = await world();
    grant(w.game, w.a, 40, 40, 40);
    teach(w, w.a, "rockets", "ai");
    w.a.addGold(60_000_000n);
    w.game.addExecution(
      new ConstructionExecution(w.a, UnitType.Spaceport, w.game.ref(60, 60)),
    );
    w.run(320);
    const [port] = w.a.units(UnitType.Spaceport);
    expect(port.level()).toBe(1);
    for (let level = 2; level <= 3; level++) {
      w.game.addExecution(new UpgradeStructureExecution(w.a, port.id()));
      w.run(620);
      expect(port.level()).toBe(level);
    }
    expect(w.epoch.of(w.a)!.voyageAt).not.toBeNull();
    expect(w.a.canUpgradeUnit(port)).toBe(false);
    // Buildings go with the ground they stand on. A lone tile would be
    // swallowed again at once, so take the whole eastern half.
    for (const t of [...w.a.tiles()]) if (w.game.x(t) >= 56) w.b.conquer(t);
    w.run(20);
    expect(w.epoch.of(w.a)!.voyageAt).toBeNull();
    expect(port.level()).toBe(2);
    for (const t of [...w.b.tiles()]) if (w.game.x(t) < 100) w.a.conquer(t);
    w.run(5);
    w.game.addExecution(new UpgradeStructureExecution(w.a, port.id()));
    w.run(1600);
    expect(w.game.getWinner()).toBe(w.a);
  });
});

describe("combat", () => {
  test("strength, speed and the age gap decide what an attack costs", async () => {
    const w = await world(["rome", "greece"]);
    w.run(15);
    const combat = () =>
      w.game.config().epochCombat(w.game, w.a, w.b, w.game.ref(100, 100))!;
    const even = combat().strength;
    // Bravo is at home, and small enough to fight for what is left.
    expect(even).toBeCloseTo(1.08 / HOME_GROUND[0] / cornered(0), 2);
    w.epoch.of(w.a)!.age = 2;
    expect(combat().strength).toBeGreaterThan(even * 1.15);
    w.epoch.of(w.a)!.age = 0;
    w.epoch.of(w.b)!.age = 2;
    expect(combat().strength).toBeLessThan(even);
  });

  test("an attack with better arms loses fewer troops", async () => {
    const losses = async (strong: boolean) => {
      const w = await world();
      grant(w.game, w.a, 40, 40, 50);
      grant(w.game, w.b, 90, 40, 50);
      if (strong) teach(w, w.a, "forts", "catapult", "cannon");
      // Past the immunity every game opens with.
      w.run(80);
      w.a.setTroops(400_000);
      w.b.setTroops(150_000);
      const land = w.a.numTilesOwned();
      w.game.addExecution(new AttackExecution(200_000, w.a, w.b.id()));
      w.run(12);
      const taken = w.a.numTilesOwned() - land;
      const left = w.a.outgoingAttacks()[0]?.troops() ?? 0;
      return (200_000 - left) / Math.max(1, taken);
    };
    expect(await losses(true)).toBeLessThan((await losses(false)) * 0.9);
  });
});

describe("buildings that become something else", () => {
  test("commerce sends caravans, then coaches on roads, then trains", async () => {
    const w = await world();
    grant(w.game, w.a, 40, 40, 60);
    teach(w, w.a, "commerce");
    w.a.addGold(5_000_000n);
    const build = (type: UnitType, x: number) =>
      w.game.addExecution(
        new ConstructionExecution(w.a, type, w.game.ref(x, 60)),
      );
    build(UnitType.Factory, 60);
    build(UnitType.City, 80);
    w.run(80);
    const [commerce] = w.a.units(UnitType.Factory);
    expect(commerce.hasTrainStation()).toBe(true);
    expect(w.a.units(UnitType.City)[0].hasTrainStation()).toBe(true);
    /** Runs until one arrives: its length and what it earned. */
    const arrival = () => {
      while (w.a.units(UnitType.Train).length > 0) w.run(1);
      for (let i = 0; i < 3000 && !w.a.units(UnitType.Train).length; i++)
        w.run(1);
      const units = w.a.units(UnitType.Train).length;
      const before = w.a.trainGold();
      for (let i = 0; i < 300 && w.a.trainGold() === before; i++) w.run(1);
      return { units, gold: Number(w.a.trainGold() - before) };
    };
    const caravan = arrival();
    expect(caravan.units).toBe(3);
    expect(caravan.gold).toBeGreaterThan(0);
    teach(w, w.a, "roads");
    const coach = arrival();
    expect(coach.units).toBe(4);
    expect(coach.gold).toBeGreaterThan(caravan.gold * 1.5);
    teach(w, w.a, "industry");
    const train = arrival();
    expect(train.units).toBe(7);
    expect(train.gold).toBeGreaterThan(coach.gold * 1.4);
  });

  test("a catapult turns into what comes later, then hydrogen bombs", async () => {
    const w = await world();
    const allows = (type: UnitType) => w.epoch.allows(w.a, type);
    const cost = (type: UnitType) =>
      Number(w.game.unitInfo(type).cost(w.game, w.a));
    expect(allows(UnitType.MissileSilo)).toBe(false);
    teach(w, w.a, "catapult");
    expect(cost(UnitType.AtomBomb)).toBe(40_000);
    teach(w, w.a, "cannon", "firebomb");
    expect(cost(UnitType.AtomBomb)).toBe(600_000);
    expect(allows(UnitType.MissileSilo)).toBe(true);
    expect(allows(UnitType.AtomBomb)).toBe(true);
    expect(allows(UnitType.HydrogenBomb)).toBe(false);
    expect(allows(UnitType.MIRV)).toBe(false);
    teach(w, w.a, "hydrogen_bomb");
    expect(allows(UnitType.HydrogenBomb)).toBe(true);
    expect(allows(UnitType.MIRV)).toBe(true);
    expect(cost(UnitType.HydrogenBomb)).toBe(5_000_000);
    expect(cost(UnitType.MIRV)).toBe(25_000_000);
  });
});
