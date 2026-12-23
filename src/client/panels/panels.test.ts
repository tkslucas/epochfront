import type { EpochPrivate } from "@openfront/engine-api/epoch/State";
import {
  researchPath,
  TECHS,
  type TechId,
} from "@openfront/engine-api/epoch/Techs";
import type { GameView } from "../view";
import { Recorder } from "./chronicle/Recorder";
import { FakeWorld } from "./dev/FakeWorld";
import { LORE } from "./lore";
import { clock, suggestTechs, techStates, techsToAdvance } from "./research";
import { tell, type Teller } from "./story";
import { artOf } from "./WonderCard";
import { wonderStates } from "./wonderStates";

function own(over: Partial<EpochPrivate> = {}): EpochPrivate {
  return {
    player: 1,
    known: [],
    eurekas: [],
    queue: [],
    progress: {},
    costs: {},
    eurekaProgress: {},
    science: 2,
    taught: { allies: 0, trade: 0 },
    goldRate: 0,
    tradeRate: 0,
    chooseBy: null,
    learnNext: null,
    scoutPrice: 0,
    resources: {},
    raised: [],
    heritageAt: null,
    adjacency: {},
    ...over,
  };
}

describe("research", () => {
  it("tells apart what can be learned now and what waits", () => {
    const states = techStates(
      own({
        known: ["bronze_working"],
        queue: ["agriculture", "philosophy"],
        costs: { agriculture: 100 } as EpochPrivate["costs"],
        progress: { agriculture: 40 },
      }),
      0,
    );
    expect(states.get("bronze_working")!.status).toBe("known");
    expect(states.get("agriculture")).toMatchObject({
      status: "researching",
      seconds: 30,
    });
    expect(states.get("philosophy")).toMatchObject({
      status: "queued",
      order: 2,
    });
    expect(states.get("sailing")!.status).toBe("available");
    // Its requirement is known, but its age has not come.
    expect(states.get("castles")!.status).toBe("locked");
  });

  it("suggests what a eureka already helps pay for", () => {
    const costs = Object.fromEntries(
      ["bronze_working", "sailing"].map((id) => [id, 100]),
    );
    const states = techStates(
      own({ known: ["agriculture"], costs, eurekas: ["bronze_working"] }),
      0,
    );
    const [first] = suggestTechs(states, 0);
    expect(first.state.def.id).toBe("bronze_working");
    expect(first.why).toBe("Eureka met");
  });

  it("counts what is left before the next age", () => {
    const known: TechId[] = ["agriculture", "currency"];
    expect(techsToAdvance(known, 0)).toBe(1);
    expect(techsToAdvance([], 7)).toBe(0);
  });

  it("writes durations", () => {
    expect([clock(-3), clock(9), clock(75), clock(3700)]).toEqual([
      "0:00",
      "0:09",
      "1:15",
      "1h 1m",
    ]);
  });
});

describe("story", () => {
  const teller: Teller = {
    me: 1,
    myAge: 1,
    player: () => null,
    racing: () => false,
    atWar: (player) => player === 3,
  };

  it("keeps rivals' small steps quiet", () => {
    expect(
      tell({ kind: "tech", player: 2, tech: "agriculture" }, teller),
    ).toBeNull();
    expect(
      tell({ kind: "age", player: 2, age: 1, first: false }, teller),
    ).toBeNull();
    expect(
      tell({ kind: "age", player: 1, age: 2, first: false }, teller)!.kind,
    ).toBe("ceremony");
  });

  it("warns of a golden age of conquest only in a war", () => {
    const calls = (player: number) =>
      tell({ kind: "edict", player, edict: "conquest" }, teller);
    expect(calls(2)).toBeNull();
    expect(calls(3)!.kind).toBe("aside");
  });

  it("keeps what is none of ours out of the way", () => {
    const wonder = "great_pyramid";
    const taken = (player: number, from: number) =>
      tell({ kind: "wonder_taken", player, from, wonder, tile: 5 }, teller)!;
    expect(taken(2, 3).kind).toBe("aside");
    expect(taken(2, 1).kind).toBe("banner");
    expect(taken(1, 2).kind).toBe("card");
    expect(
      tell({ kind: "wonder_built", player: 2, wonder, tile: 5 }, teller)!.kind,
    ).toBe("aside");
    const beats = (player: number) =>
      tell({ kind: "conquest", player, loser: 3 }, teller)!.kind;
    expect(beats(2)).toBe("aside");
    expect(beats(1)).toBe("banner");
    const eureka = { kind: "eureka", tech: "agriculture" } as const;
    expect(tell({ ...eureka, player: 1 }, teller)!.kind).toBe("aside");
    expect(tell({ ...eureka, player: 2 }, teller)).toBeNull();
  });
});

describe("the tech tree", () => {
  it("asks only for what an earlier age has", () => {
    for (const t of TECHS) {
      for (const r of t.requires) {
        expect(TECHS.find((q) => q.id === r)!.age).toBeLessThan(t.age);
      }
    }
  });

  it("has everyone learn Currency before the Renaissance", () => {
    for (const t of TECHS.filter((t) => t.age === 2)) {
      expect(researchPath(t.id, new Set())).toContain("currency");
    }
  });
});

describe("the wonders menu", () => {
  it("shows our own site, and nothing of a rival's", () => {
    const world = new FakeWorld();
    const site = () =>
      wonderStates(world as unknown as GameView).find(
        (s) => s.def.id === "saint_basils",
      )!.site;
    world.begin(world.list[1], "saint_basils", 60);
    expect(site()).toBeNull();
    world.begin(world.list[0], "saint_basils", 60);
    expect(site()?.secondsLeft).toBe(60);
  });
});

describe("wonder cards", () => {
  it("has a picture and a line for each", () => {
    for (const id of Object.keys(LORE) as (keyof typeof LORE)[]) {
      expect(artOf(id)).toMatch(/webp/);
    }
  });
});

describe("Recorder", () => {
  function world() {
    const owners = new Uint16Array(400 * 200);
    let tick = 0;
    const game = {
      width: () => 400,
      height: () => 200,
      ref: (x: number, y: number) => y * 400 + x,
      ownerID: (t: number) => owners[t],
      ticks: () => tick,
      inSpawnPhase: () => false,
    } as unknown as GameView;
    return {
      recorder: new Recorder(game),
      paint: (x0: number, x1: number, owner: number) => {
        for (let y = 0; y < 200; y++)
          owners.fill(owner, y * 400 + x0, y * 400 + x1);
      },
      wait: (ticks: number) => (tick += ticks),
    };
  }
  const count = (grid: Uint16Array, owner: number) =>
    grid.reduce((n, o) => n + Number(o === owner), 0);

  it("plays back any moment of a long game, thinned or not", () => {
    const { recorder, paint, wait } = world();
    const total = recorder.cols * recorder.rows;
    for (let i = 0; i < 1500; i++) {
      if (i === 400) paint(0, 200, 1);
      if (i === 900) paint(100, 400, 2);
      recorder.tick();
      wait(50);
    }
    expect(recorder.length).toBeLessThanOrEqual(600);
    const at = (i: number) => recorder.gridAt(recorder.frameAt(i * 50));
    expect(count(at(300), 0)).toBe(total);
    expect(count(at(700), 1) / total).toBeCloseTo(0.5, 1);
    expect(count(at(1400), 1) / total).toBeCloseTo(0.25, 1);
    expect(count(at(1400), 2) / total).toBeCloseTo(0.75, 1);
    // Going back gives the same picture.
    expect(count(at(700), 2)).toBe(0);
    expect(recorder.bytes()).toBeLessThan(400_000);
  });

  it("counts shares through time and finds neighbors", () => {
    const { recorder, paint, wait } = world();
    paint(0, 100, 1);
    recorder.tick();
    wait(50);
    paint(100, 200, 2);
    paint(300, 400, 3);
    recorder.tick();
    const shares = recorder.shares(10);
    expect(shares).toHaveLength(2);
    expect(shares[0].held.has(2)).toBe(false);
    expect(shares[1].held.get(1)).toBe(count(recorder.latest(), 1));
    expect(recorder.neighbors(1)).toEqual(new Set([2]));
  });
});
