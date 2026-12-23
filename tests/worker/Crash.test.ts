import type { ClientID, StampedIntent } from "@openfront/engine-api/Schemas";
import { ABANDON_MS } from "src/worker/Room";
import { RoomStore } from "src/worker/RoomStore";
import { LEASE_TURNS } from "src/worker/TurnLog";
import { describe, expect, it } from "vitest";
import { attack, closed, FakeClient, FakeStorage, Host } from "./Harness";

/** `SEEDS=2000 npx vitest run tests/worker/Crash.test.ts` digs deeper. */
const SEEDS = Number(process.env.SEEDS ?? 30);
const TIMEOUT = SEEDS * 2000;

function dice(seed: number) {
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const below = (n: number) => Math.floor(next() * n);
  return {
    next,
    below,
    pick: <T>(from: readonly T[]) => from[below(from.length)],
  };
}

const online = (host: Host) =>
  [...host.clients].filter((c) => c.link !== null && c.closed === null);

/** Plays at random, crashing now and then at a point `cut` chooses. */
function play(
  seed: number,
  cut: (host: Host, since: number, below: (n: number) => number) => number,
): Host {
  const { next, below, pick } = dice(seed);
  const host = new Host(false);
  const first = host.join(new FakeClient("Player 0"));
  host.send(first, { type: "begin" });
  let since = host.journal.length;
  for (let step = 0; step < 50; step++) {
    const here = online(host);
    const roll = next();
    if (roll < 0.45) {
      host.pass(below(1200), below(5) === 0 ? below(400) : below(8));
    } else if (roll < 0.7 && here.length > 0) {
      for (let i = below(6); i >= 0; i--) {
        host.intent(pick(here), { ...attack, troops: next() * 1e6 });
        host.pass(below(300));
      }
    } else if (roll < 0.8 && here.length > 0) {
      host.drop(pick(here));
    } else if (roll < 0.81) {
      host.pass(ABANDON_MS);
    } else if (roll < 0.92) {
      const away = [...host.clients].filter((c) => !here.includes(c));
      if (away.length > 0 && below(3) > 0) host.join(pick(away));
      else if (host.clients.size < 8) {
        host.join(new FakeClient(`Player ${host.clients.size}`));
      }
    } else {
      host.crash(cut(host, since, below));
      since = host.journal.length;
    }
  }
  host.crash(cut(host, since, below));
  for (const client of host.clients) host.join(client);
  host.pass(1000);
  return host;
}

describe("a crash", () => {
  it(
    "never leaves a client with turns the room doesn't have",
    () => {
      let intents = 0;
      for (let seed = 0; seed < SEEDS; seed++) {
        const host = play(
          seed,
          ({ journal }, since, below) =>
            since + below(journal.length - since + 1),
        );
        const clients = [...host.clients];
        expect(clients.every((c) => c.closed === null)).toBe(true);
        const logs = clients.map((c) => JSON.stringify(c.turns));
        expect(new Set(logs).size).toBe(1);
        intents += clients[0].intents.length;
      }
      expect(intents).toBeGreaterThan(SEEDS * 5);
    },
    TIMEOUT,
  );

  it(
    "leaves everyone who comes back in command of a nation",
    () => {
      for (let seed = SEEDS; seed < SEEDS * 2; seed++) {
        const host = play(seed, ({ commits, journal }, since, below) => {
          const cuts = commits.filter((at) => at >= since);
          return cuts[below(cuts.length)] ?? journal.length;
        });
        const [any] = [...host.clients];
        const start = any.last("start")!;
        const inCommand = new Set<ClientID>(
          start.info.players.map((p) => p.clientID),
        );
        const follow = ({ type, clientID }: StampedIntent) => {
          if (type === "takeover") inCommand.add(clientID);
          if (type === "abandon") inCommand.delete(clientID);
        };
        any.intents.forEach(follow);
        for (const { you } of host.clients) expect(inCommand).toContain(you);
      }
    },
    TIMEOUT,
  );

  it("skips no more than a lease", () => {
    const host = new Host(false);
    const ana = host.join(new FakeClient("Ana"));
    host.send(ana, { type: "begin" });
    host.pass(60_000);
    const held = ana.turns.length;
    host.crash();
    host.join(ana);
    expect(ana.turns.length - held).toBeLessThanOrEqual(LEASE_TURNS);
  });

  it("in the lobby keeps the seats and the countdown", () => {
    const host = new Host(true);
    const ana = host.join(new FakeClient("Ana"), { civ: "rome" });
    const { you } = ana;
    host.pass(5000);
    host.crash();
    host.join(ana);
    expect(ana.you).toBe(you);
    expect(ana.lobby).toMatchObject({ host: you, startsIn: 15_000 });
    expect(ana.lobby.members[0].civ).toBe("rome");
  });

  it("nobody comes back from is cleaned up in the end", () => {
    const host = new Host(false);
    const ana = host.join(new FakeClient("Ana"));
    host.send(ana, { type: "begin" });
    host.passLong(ana, 50);
    host.crash();
    host.pass(61 * 60_000);
    expect(host.room.ended).toBe(true);
  });
});

describe("storage that turns writes down", () => {
  function refusing() {
    const host = new Host(false);
    const ana = host.join(new FakeClient("Ana"));
    const bob = host.join(new FakeClient("Bob"));
    host.send(ana, { type: "begin" });
    host.pass(1000);
    host.storage.refusing = true;
    for (let i = 0; i < 20; i++) {
      host.intent(ana, attack);
      host.pass(1000);
    }
    return { host, ana, bob };
  }

  it("doesn't stop the game, or keep anyone from rejoining it", () => {
    const { host, ana, bob } = refusing();
    host.drop(bob);
    host.intent(ana, attack);
    host.pass(5000);
    host.join(bob);
    host.pass(1000);
    expect(bob.turns).toEqual(ana.turns);
    expect(ana.intents).toHaveLength(21);
    expect(host.notes.filter((n) => n === "turn refused")).toHaveLength(1);
  });

  it("gets every turn once it takes writes again", () => {
    const { host, ana, bob } = refusing();
    host.storage.refusing = false;
    host.pass(6000);
    host.crash();
    host.join(ana);
    const late = host.join(new FakeClient("Late"));
    host.join(bob);
    host.pass(1000);
    expect(late.turns).toEqual(ana.turns);
    expect(bob.turns).toEqual(ana.turns);
    expect(ana.intents.filter((i) => i.type === "attack")).toHaveLength(20);
  });

  it("turns away clients that are ahead after a crash", () => {
    const { host, ana } = refusing();
    host.crash();
    expect(host.join(ana).closed).toBe(closed("Bad"));
    expect(host.join(ana, { have: 0 }).closed).toBeNull();
  });
});

describe("what another build left", () => {
  it("loses only the intents this one doesn't know", () => {
    const host = new Host(false);
    const ana = host.join(new FakeClient("Ana"));
    host.send(ana, { type: "begin" });
    host.pass(1000);
    host.intent(ana, attack);
    host.pass(1000);
    const known = { ...attack, clientID: ana.you };
    const retired = { type: "levitate", clientID: ana.you };
    host.storage.sql.exec(
      "UPDATE turns SET intents = ? WHERE n = 10",
      JSON.stringify([retired, known]),
    );
    host.crash();
    const late = host.join(new FakeClient("Late"));
    expect(late.turns[10].intents).toEqual([known]);
  });

  it("is no room at all if it can't be read", () => {
    const notes: string[] = [];
    const storage = new FakeStorage();
    const store = new RoomStore(storage, (event) => notes.push(event));
    expect(store.load()).toBeNull();
    expect(notes).toEqual([]);
    storage.kv.put("room", { id: "abcdefgh", phase: "intermission" });
    expect(store.load()).toBeNull();
    expect(notes).toEqual(["unreadable"]);
  });
});
