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
  INTEREST_ON,
  interestOf,
  alliesTeach,
  ALLY_SCIENCE,
  BASE_SCIENCE,
  CITY_SCIENCE,
  cornered,
  HOME_GROUND,
  SIEGE_WALLS,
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
    w.epoch.research(w.a, "philosophy", "first");
    expect(w.epoch.of(w.a)!.queue).toEqual([
      "sailing",
      "currency",
      "philosophy",
    ]);
  });

  test("a tech leaves the queue with what needs it", async () => {
    const w = await world();
    const e = w.epoch.of(w.a)!;
    w.epoch.research(w.a, "philosophy", "first");
    w.epoch.research(w.a, "sailing", "out");
    expect(e.queue).toEqual(["currency"]);
    w.epoch.research(w.a, "philosophy", "last");
    w.epoch.research(w.a, "philosophy", "out");
    expect(e.queue).toEqual(["sailing", "currency"]);
  });

  test("science finishes techs, which unlock buildings", async () => {
    const w = await world();
    w.a.addGold(1_000_000n);
    grant(w.game, w.a, 40, 40, 30);
    const at = w.game.ref(55, 55);
    expect(w.a.canBuild(UnitType.City, at)).not.toBe(false);
    expect(w.a.canBuild(UnitType.Factory, at)).toBe(false);
    w.epoch.research(w.a, "currency", "first");
    nearly(w, w.a, "currency");
    w.run(30);
    expect(w.epoch.of(w.a)!.known.has("currency")).toBe(true);
    expect(w.a.canBuild(UnitType.Factory, at)).not.toBe(false);
    expect(w.moments).toContainEqual(
      expect.objectContaining({ kind: "tech", tech: "currency" }),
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
    teach(w, w.a, "philosophy");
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
    // Bronze working came with Rome.
    expect([...e.known]).toEqual(["bronze_working"]);
    w.epoch.research(w.a, "sailing", "last");
    nearly(w, w.a, "sailing");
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
    w.epoch.research(w.a, "sailing", "first");
    w.run(10);
    expect(e.learnBy).toBeNull();
    w.epoch.research(w.a, "sailing", "out");
    w.run(LEARN_CHOICE_TICKS - 20);
    expect(e.queue).toEqual([]);
    w.run(40);
    expect(e.queue).toHaveLength(1);
    // Later ages start with the path's own.
    e.queue = [];
    e.age = 1;
    teach(w, w.a, "bronze_working", "sailing");
    w.run(LEARN_CHOICE_TICKS + 20);
    const [id] = e.queue;
    expect(id).toBe("navigation");
  });

  test("a tech is out of reach until its age", async () => {
    const w = await world();
    const e = w.epoch.of(w.a)!;
    const castles = TECHS.find((t) => t.id === "castles")!;
    teach(w, w.a, "currency");
    expect(e.canResearch(castles)).toBe(false);
    e.age = 1;
    expect(e.canResearch(castles)).toBe(true);
  });

  test("bankers earn interest on what is saved, up to a point", async () => {
    const w = await world();
    const config = w.game.config();
    w.a.addGold(1_200_000n - w.a.gold());
    expect(interestOf(w.a)).toBe(0);
    const before = config.goldAdditionRate(w.a);
    teach(w, w.a, "banking");
    w.run(20);
    // A twentieth of 1.2M a minute, and none of it for a second fortune.
    expect(interestOf(w.a)).toBeGreaterThan(999);
    expect(config.goldAdditionRate(w.a)).toBeGreaterThan(before + 99n);
    w.a.addGold(BigInt(INTEREST_ON));
    const most = interestOf(w.a);
    w.a.addGold(BigInt(INTEREST_ON));
    expect(interestOf(w.a)).toBe(most);
  });

  test("eurekas pay part of a tech", async () => {
    const w = await world(["britain", "greece"]);
    w.run(20);
    w.epoch.conquered(w.a, w.b);
    w.run(20);
    const e = w.epoch.of(w.a)!;
    expect(e.eurekas.has("bronze_working")).toBe(true);
    expect(e.progress.get("bronze_working")).toBeGreaterThan(10);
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
    expect(w.a.mod("defense")).toBeCloseTo(0.05);
    w.run(50);
    expect(e.deeds.villages).toBe(1);
  });

  test("strategic resources do nothing until their tech", async () => {
    const w = await world(["britain", "greece"], near);
    grant(w.game, w.a, 50, 45, 20);
    w.run(20);
    // The volcano gives its own bonus from the start.
    const before = w.a.mod("attack");
    teach(w, w.a, "bronze_working");
    w.run(20);
    expect(w.a.mod("attack") - before).toBeCloseTo(0.08 + 0.06);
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
    expect(w.epoch.of(w.a)!.deeds).toMatchObject({ villages: 1, landmarks: 1 });
    expect(w.epoch.of(w.b)!.deeds).toMatchObject({ villages: 0, landmarks: 0 });
  });

  test("once there it wanders to what is in sight, which keeps it going", async () => {
    const out = async (placed: (game: Game) => PlacedFeature[]) => {
      const w = await world(["rome", "greece"], placed);
      w.a.addGold(20_000n);
      w.epoch.sendScout(w.a, w.game.ref(90, 50));
      let ticks = 0;
      while (w.epoch.scoutsOf(w.a) > 0 && ticks < 4000) {
        w.run(5);
        ticks += 5;
      }
      return { ticks, villages: w.epoch.of(w.a)!.deeds.villages };
    };
    const bare = await out(() => []);
    const rich = await out((game) => [village(game, 115, 70)]);
    expect(bare.villages).toBe(0);
    expect(rich.villages).toBe(1);
    // About a minute, and the walk out of sight; finds add to it.
    expect(bare.ticks).toBeGreaterThan(600);
    expect(bare.ticks).toBeLessThan(700);
    expect(rich.ticks).toBeGreaterThan(bare.ticks);
  });

  test("supplies last on their own land and an ally's", async () => {
    const out = async (owner: "own" | "ally" | "rival") => {
      const w = await world();
      grant(w.game, owner === "own" ? w.a : w.b, 0, 0, 200);
      if (owner === "ally") {
        w.a.createAllianceRequest(w.b)!.accept();
        expect(w.a.isAlliedWith(w.b)).toBe(true);
      }
      w.a.addGold(20_000n);
      w.epoch.sendScout(w.a, w.game.ref(170, 60));
      w.run(1200);
      return w.epoch.scoutsOf(w.a);
    };
    expect(await out("own")).toBe(1);
    expect(await out("ally")).toBe(1);
    expect(await out("rival")).toBe(0);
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
    w.run(1200);
    expect(w.epoch.scoutsOf(w.a)).toBe(0);
    const { age } = w.epoch.of(w.a)!;
    expect(w.epoch.priceOfScout(w.a)).toBe(scoutPrice(age, false, 0));
  });
});

describe("spies", () => {
  /** Two neighbors, one with spies, the other with something to take. */
  const rivals = async (...built: [UnitType, number, number][]) => {
    const w = await world();
    grant(w.game, w.a, 20, 20, 70);
    grant(w.game, w.b, 90, 20, 80);
    teach(w, w.a, "printing_press");
    w.a.addGold(100_000n);
    w.b.addGold(1_000_000n);
    const units = built.map(([type, x, y]) =>
      w.b.buildUnit(type as UnitType.Factory, w.game.ref(x, y), {}),
    );
    const spy = (x: number, y: number) =>
      w.epoch.sendScout(w.a, w.game.ref(x, y));
    const told = (kind: Moment["kind"]) =>
      w.moments.filter((m) => m.kind === kind);
    return { ...w, w, units, spy, told };
  };

  test("gold from a market counts once they are home", async () => {
    const { w, a, b, spy, told } = await rivals([UnitType.Factory, 120, 50]);
    expect(w.epoch.priceOfScout(a)).toBe(30_000);
    // Near enough means the building.
    spy(126, 54);
    expect(w.epoch.scoutsOf(a)).toBe(1);
    w.run(120);
    expect(told("spy_stole")).toHaveLength(0);
    let before = b.gold();
    for (let i = 0; i < 300 && told("spy_stole").length === 0; i++) {
      before = b.gold();
      w.run(1);
    }
    const [stolen] = told("spy_stole");
    expect(stolen).toMatchObject({ victim: b.smallID(), what: "gold" });
    const { amount } = stolen as { amount: number };
    expect(amount).toBeGreaterThan(80_000);
    expect(amount).toBeLessThan(130_000);
    expect(Number(before - b.gold())).toBeGreaterThan(amount * 0.9);
    w.run(10);
    expect(w.epoch.scoutsOf(a)).toBe(0);
  });

  test("science from a city goes to what is being learned", async () => {
    const { w, a, b, spy, told } = await rivals([UnitType.City, 110, 50]);
    w.epoch.research(a, "sailing", "first");
    w.epoch.of(b)!.science = 5;
    spy(110, 50);
    w.run(400);
    expect(told("spy_stole")).toHaveLength(1);
    expect(told("spy_stole")[0]).toMatchObject({ what: "science" });
  });

  test("a fort is out for 20 seconds, and doesn't catch its own visitor", async () => {
    const { w, units, spy, told } = await rivals([
      UnitType.DefensePost,
      110,
      50,
    ]);
    const fort = units[0].id();
    spy(110, 50);
    let ticks = 0;
    for (; ticks < 400 && !w.epoch.spying.fortDown(fort); ticks++) w.run(1);
    expect(told("spy_fort")).toHaveLength(1);
    expect(told("spy_caught")).toHaveLength(0);
    w.run(190);
    expect(w.epoch.spying.fortDown(fort)).toBe(true);
    w.run(15);
    expect(w.epoch.spying.fortDown(fort)).toBe(false);
  });

  test("a fort nearby catches them, and nothing is lost", async () => {
    const { w, a, b, spy, told } = await rivals(
      [UnitType.Factory, 120, 50],
      [UnitType.DefensePost, 125, 50],
    );
    spy(120, 50);
    w.run(500);
    expect(told("spy_caught")).toEqual([
      expect.objectContaining({ player: a.smallID(), by: b.smallID() }),
    ]);
    expect(told("spy_stole")).toHaveLength(0);
    expect(w.epoch.scoutsOf(a)).toBe(0);
  });

  test("allies and buildings on their guard are left alone", async () => {
    const { w, a, b, units, spy, told } = await rivals([
      UnitType.Factory,
      110,
      50,
    ]);
    expect(w.epoch.spying.open(a, units[0])).toBe(true);
    spy(110, 50);
    for (let i = 0; i < 400 && told("spy_stole").length === 0; i++) w.run(1);
    expect(told("spy_stole")).toHaveLength(1);
    expect(w.epoch.spying.open(a, units[0])).toBe(false);
    w.run(600);
    expect(w.epoch.spying.open(a, units[0])).toBe(true);
    a.createAllianceRequest(b)!.accept();
    expect(w.epoch.spying.open(a, units[0])).toBe(false);
    a.addGold(100_000n);
    spy(110, 50);
    w.run(400);
    expect(told("spy_stole")).toHaveLength(1);
  });

  test("scouts already out become spies, and can be sent to a building", async () => {
    const { w, a, spy, told } = await rivals([UnitType.Factory, 120, 50]);
    w.epoch.of(a)!.known.delete("printing_press");
    spy(110, 80);
    w.run(20);
    teach(w, a, "printing_press");
    w.run(10);
    w.epoch.sendScout(a, w.game.ref(120, 50), 1000 + a.smallID());
    w.run(500);
    expect(told("spy_stole")).toHaveLength(1);
  });

  test("a game saved while one hides, or a fort is out, goes on the same", async () => {
    const { w, spy } = await rivals(
      [UnitType.Factory, 110, 40],
      [UnitType.DefensePost, 110, 80],
    );
    spy(110, 80);
    w.a.addGold(100_000n);
    w.run(80);
    spy(110, 40);
    for (let i = 0; i < 400 && !w.epoch.spying.anyFortDown(); i++) w.run(1);
    w.run(10);
    expect(w.epoch.spying.anyFortDown()).toBe(true);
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
      teach(w, p, "currency");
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
    teach(w, w.a, "rocketry", "ai");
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
    expect(even).toBeCloseTo(1.16 / HOME_GROUND[0] / cornered(0), 2);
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
      if (strong) teach(w, w.a, "bronze_working", "castles", "gunpowder");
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

  test("forts help attacks nearby once their owner builds castles", async () => {
    const w = await world();
    grant(w.game, w.a, 40, 40, 50);
    grant(w.game, w.b, 90, 40, 50);
    w.a.addGold(1_000_000n);
    teach(w, w.a, "bronze_working");
    w.a.buildUnit(UnitType.DefensePost, w.game.ref(80, 60), {});
    w.run(5);
    const at = (x: number) =>
      w.game.config().epochCombat(w.game, w.a, w.b, w.game.ref(x, 60))!;
    expect(at(95).walls).toBe(1);
    teach(w, w.a, "castles");
    expect(at(95).walls).toBe(SIEGE_WALLS);
    expect(at(95).strength).toBeGreaterThan(at(130).strength * 1.1);
    expect(at(130).walls).toBe(1);
  });
});

describe("buildings that become something else", () => {
  test("commerce sends caravans, and trains once its owner knows industry", async () => {
    const w = await world();
    grant(w.game, w.a, 40, 40, 60);
    teach(w, w.a, "currency");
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
    teach(w, w.a, "industrialization");
    const train = arrival();
    expect(train.units).toBe(7);
    expect(train.gold).toBeGreaterThan(caravan.gold * 3);
  });

  test("Flight brings atom bombs, Nuclear Fission the bigger ones", async () => {
    const w = await world();
    const allows = (type: UnitType) => w.epoch.allows(w.a, type);
    teach(w, w.a, "flight");
    expect(allows(UnitType.MissileSilo)).toBe(true);
    expect(allows(UnitType.AtomBomb)).toBe(true);
    expect(allows(UnitType.HydrogenBomb)).toBe(false);
    expect(allows(UnitType.MIRV)).toBe(false);
    teach(w, w.a, "nuclear_fission");
    expect(allows(UnitType.HydrogenBomb)).toBe(true);
    expect(allows(UnitType.MIRV)).toBe(true);
    const cost = (type: UnitType) =>
      Number(w.game.unitInfo(type).cost(w.game, w.a));
    expect(cost(UnitType.HydrogenBomb)).toBe(5_000_000);
    expect(cost(UnitType.MIRV)).toBe(25_000_000);
  });
});
