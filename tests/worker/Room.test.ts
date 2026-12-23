import { GameType } from "@openfront/engine-api/game/GameTypes";
import {
  defaultRoomSettings,
  MAX_HUMANS,
  type RoomSettings,
} from "@openfront/shared/Protocol";
import {
  ABANDON_MS,
  COUNTDOWN_MS,
  KEEP_MS,
  LOBBY_GRACE_MS,
  LOOK_AROUND_MS,
  SILENT_MS,
} from "src/worker/Room";
import { describe, expect, it } from "vitest";
import { attack, closed, FakeClient, Host } from "./Harness";

const names = (host: Host) => host.room.info().members.map((m) => m.username);

/** A private game under way, with these players in it. */
function game(...usernames: string[]) {
  const host = new Host(false);
  const clients = usernames.map((name) => host.join(new FakeClient(name)));
  host.send(clients[0], { type: "begin" });
  return { host, clients };
}

describe("lobby", () => {
  it("seats players, and gives a token the same seat again", () => {
    const host = new Host(false);
    const ana = host.join(new FakeClient("Ana"));
    const bo = host.join(new FakeClient("Bob"));
    expect(ana.lobby.members.map((m) => m.username)).toEqual(["Ana", "Bob"]);
    expect(ana.lobby.host).toBe(ana.you);
    const before = bo.you;
    host.drop(bo);
    expect(ana.lobby.members[1].connected).toBe(false);
    host.join(bo);
    expect(bo.you).toBe(before);
    expect(ana.lobby.members).toHaveLength(2);
  });

  it("frees a seat after a while and passes the host on", () => {
    const host = new Host(false);
    const ana = host.join(new FakeClient("Ana"));
    const bo = host.join(new FakeClient("Bob"));
    host.drop(ana);
    host.pass(LOBBY_GRACE_MS - 1);
    expect(bo.lobby.host).toBe(ana.you);
    host.pass(1);
    expect(bo.lobby.host).toBe(bo.you);
    expect(names(host)).toEqual(["Bob"]);
  });

  it("closes the older of two tabs", () => {
    const host = new Host(false);
    const ana = host.join(new FakeClient("Ana"));
    const tab = ana.link!;
    host.join(ana);
    expect(tab.closed).toBe(closed("Replaced"));
    host.room.leave(tab);
    expect(host.room.info().members[0].connected).toBe(true);
  });

  it("lets several people lead the same country", () => {
    const host = new Host(false);
    const [rome, britain] = ["rome", "britain"] as const;
    const ana = host.join(new FakeClient("Ana"), { civ: rome });
    const bo = host.join(new FakeClient("Bob"), { civ: rome });
    const civs = () => host.room.info().members.map((m) => m.civ);
    expect(civs()).toEqual([rome, rome]);
    host.send(bo, { type: "civ", civ: britain });
    host.send(ana, { type: "civ", civ: null });
    expect(civs()).toEqual([null, britain]);
  });

  it("lets only the host change settings and begin", () => {
    const host = new Host(false);
    const ana = host.join(new FakeClient("Ana"));
    const bo = host.join(new FakeClient("Bob"));
    const settings: RoomSettings = {
      ...defaultRoomSettings(9),
      nations: 0,
      twists: ["revealed", "rich"],
    };
    host.send(bo, { type: "settings", settings });
    host.send(bo, { type: "begin" });
    expect(ana.lobby.settings.world.seed).toBe(7);
    host.send(ana, { type: "settings", settings });
    expect(bo.lobby.settings).toEqual(settings);
    host.send(ana, { type: "begin" });
    const start = bo.last("start")!;
    expect(start.info.config).toMatchObject({
      gameType: GameType.Private,
      nations: "disabled",
      startingGold: 1_000_000,
      randomSpawn: false,
      epoch: { fog: false },
    });
    expect(start.info.players.map((p) => p.username)).toEqual(["Ana", "Bob"]);
  });

  it("starts an open room on a countdown newcomers can stretch", () => {
    const host = new Host(true);
    const ana = host.join(new FakeClient("Ana"));
    expect(ana.lobby.startsIn).toBe(COUNTDOWN_MS);
    host.pass(5000);
    host.join(new FakeClient("Bob"));
    expect(ana.lobby.startsIn).toBe(15_000);
    host.pass(12_000);
    host.join(new FakeClient("Cyd"));
    expect(ana.lobby.startsIn).toBe(8000);
    host.pass(7999);
    expect(ana.last("start")).toBeUndefined();
    host.pass(1);
    expect(ana.last("start")!.info.config.gameType).toBe(GameType.Public);
  });

  it("stops the countdown when nobody is left", () => {
    const host = new Host(true);
    const ana = host.join(new FakeClient("Ana"));
    host.pass(5000);
    host.drop(ana);
    host.pass(COUNTDOWN_MS);
    expect(host.room.info()).toMatchObject({ phase: "lobby", startsIn: null });
    host.join(ana);
    expect(ana.lobby.startsIn).toBe(COUNTDOWN_MS);
  });

  it("sleeps through the countdown and still starts", () => {
    const host = new Host(true);
    const ana = host.join(new FakeClient("Ana"));
    host.sleep();
    host.pass(COUNTDOWN_MS);
    host.pass(1000);
    expect(ana.turns).toHaveLength(10);
  });

  it("is full at twelve", () => {
    const host = new Host(false);
    const all = Array.from({ length: MAX_HUMANS + 1 }, (_, i) =>
      host.join(new FakeClient(`Player ${i}`)),
    );
    expect(all.map((c) => c.closed).filter(Boolean)).toEqual([closed("Full")]);
    expect(all.at(-1)!.closed).toBe(closed("Full"));
  });

  it("forgets a room nobody is in", () => {
    const host = new Host(false);
    host.pass(KEEP_MS - 1);
    expect(host.room.ended).toBe(false);
    host.pass(1);
    expect(host.room.ended).toBe(true);
  });

  it("refuses anything but a join first, and garbage at any time", () => {
    const host = new Host(false);
    const ana = host.join(new FakeClient("Ana"));
    host.room.receive(ana.link!, new Uint8Array([250, 1, 2]));
    expect(ana.closed).toBe(closed("Bad"));
    const bo = new FakeClient("Bob");
    host.join(bo);
    host.drop(bo);
    const link = {
      clientID: null,
      closed: 0,
      send() {},
      close: (c: number) => void (link.closed = c),
    };
    host.room.receive(link, bo.encode({ type: "begin" }));
    expect(link.closed).toBe(closed("Bad"));
  });
});

describe("game", () => {
  it("relays stamped intents in the same turns to everyone", () => {
    const { host, clients } = game("Ana", "Bob");
    const [ana, bo] = clients;
    host.pass(1000);
    host.intent(ana, attack);
    host.intent(bo, { type: "spawn", tile: 4 });
    host.pass(1000);
    expect(ana.turns).toHaveLength(20);
    expect(ana.turns).toEqual(bo.turns);
    expect(ana.turns[10].intents).toEqual([
      { ...attack, clientID: ana.you },
      { type: "spawn", tile: 4, clientID: bo.you },
    ]);
  });

  it("drops intents only the room may give", () => {
    const { host, clients } = game("Ana");
    const [ana] = clients;
    host.intent(ana, { type: "abandon" });
    host.intent(ana, { type: "takeover", username: "Mallory" });
    host.intent(ana, { type: "mark_disconnected", isDisconnected: true });
    host.intent(ana, { type: "toggle_pause", paused: true });
    host.pass(500);
    expect(ana.intents).toEqual([]);
    expect(ana.closed).toBeNull();
  });

  it("slows down a client that floods it", () => {
    const { host, clients } = game("Ana");
    for (let i = 0; i < 200; i++) host.intent(clients[0], attack);
    host.pass(1000);
    expect(clients[0].intents).toHaveLength(30);
    expect(clients[0].closed).toBeNull();
  });

  it("keeps writes affordable when every turn has orders", () => {
    const { host, clients } = game("Ana", "Bob", "Cyd", "Dia");
    const before = host.writes();
    for (let i = 0; i < 1200; i++) {
      host.intent(clients[i % 4], attack);
      host.pass(100);
    }
    expect(host.writes() - before).toBeLessThan(60 + 3 * 120 + 10);
    const counts = clients.map((c) => c.intents.length);
    expect(new Set(counts).size).toBe(1);
    expect(counts[0]).toBeGreaterThan(1190);
  });

  it("writes once every five seconds while nothing is ordered", () => {
    const { host } = game("Ana");
    const before = host.writes();
    host.pass(50_000);
    expect(host.writes() - before).toBe(10);
  });

  it("gives a returning player only the turns they lack", () => {
    const { host, clients } = game("Ana", "Bob");
    const [ana, bo] = clients;
    host.pass(1000);
    host.drop(bo);
    host.intent(ana, attack);
    host.pass(3000);
    host.join(bo);
    expect(bo.last("start")!.turns[0].turnNumber).toBe(10);
    host.pass(1000);
    expect(bo.turns).toEqual(ana.turns);
    expect(bo.intents).toEqual([{ ...attack, clientID: ana.you }]);
  });

  it("hands a nation to the AI after a minute away, and back", () => {
    const { host, clients } = game("Ana", "Bob");
    const [ana, bo] = clients;
    host.drop(bo);
    host.pass(ABANDON_MS - 100);
    expect(ana.intents).toEqual([]);
    host.pass(200);
    expect(ana.intents).toEqual([{ type: "abandon", clientID: bo.you }]);
    expect(names(host)).toEqual(["Ana"]);
    host.pass(ABANDON_MS);
    host.join(bo);
    host.pass(100);
    expect(ana.intents.slice(1)).toEqual([
      { type: "takeover", username: "Bob", clientID: bo.you },
    ]);
    host.drop(bo);
    host.pass(ABANDON_MS + 100);
    expect(ana.intents).toHaveLength(3);
  });

  it("seats a late joiner on an AI nation in the very next turn", () => {
    const { host, clients } = game("Ana");
    const [ana] = clients;
    host.pass(1000);
    const cy = host.join(new FakeClient("Cyd"));
    expect(cy.last("start")!.turns).toHaveLength(10);
    // Everyone simulates from the same start, so they are not in it.
    expect(cy.last("start")!.info).toEqual(ana.last("start")!.info);
    host.pass(100);
    host.intent(cy, attack);
    host.pass(1000);
    expect(cy.turns[10].intents).toEqual([
      { type: "takeover", username: "Cyd", clientID: cy.you },
    ]);
    expect(cy.intents.at(-1)).toEqual({ ...attack, clientID: cy.you });
    expect(ana.turns).toEqual(cy.turns);
  });

  it("takes twelve humans, not counting those who left for good", () => {
    const { host, clients } = game(
      ...Array.from({ length: MAX_HUMANS }, (_, i) => `Player ${i}`),
    );
    expect(host.join(new FakeClient("Late")).closed).toBe(closed("Full"));
    host.drop(clients[3]);
    expect(host.join(new FakeClient("Late")).closed).toBe(closed("Full"));
    host.pass(ABANDON_MS + 100);
    expect(host.join(new FakeClient("Late")).closed).toBeNull();
    expect(host.join(clients[3]).closed).toBe(closed("Full"));
  });

  it("freezes when everyone leaves and resumes on the next turn", () => {
    const { host, clients } = game("Ana", "Bob");
    const [ana, bo] = clients;
    host.intent(ana, attack);
    host.pass(1230);
    host.drop(ana);
    host.drop(bo);
    const at = host.writes();
    host.pass(20 * 60_000);
    expect(host.writes()).toBe(at);
    host.sleep();
    host.join(bo);
    host.pass(1000);
    // Neither was away long: the game stood still.
    host.join(ana);
    host.pass(1000);
    expect(bo.turns).toHaveLength(32);
    expect(ana.turns).toEqual(bo.turns);
    expect(ana.intents).toEqual([{ ...attack, clientID: ana.you }]);
  });

  it("forgets a frozen game after half an hour", () => {
    const { host, clients } = game("Ana");
    host.passLong(clients[0], 40);
    host.drop(clients[0]);
    host.pass(KEEP_MS - 1);
    expect(host.room.ended).toBe(false);
    host.pass(1);
    expect(host.room.ended).toBe(true);
  });

  it("lets go of a client that has gone silent", () => {
    const { host, clients } = game("Ana", "Bob");
    const [ana, bo] = clients;
    bo.hashOf = () => null;
    host.pass(SILENT_MS - 1000);
    host.send(ana, { type: "ping", at: 61 });
    expect(bo.closed).toBeNull();
    host.pass(3000);
    expect(ana.closed).toBeNull();
    expect(bo.closed).toBe(1001);
    expect(ana.last("pong")).toEqual({ type: "pong", at: 61 });
  });

  it("tells whoever is out of sync, once", () => {
    const { host, clients } = game("Ana", "Bob", "Cyd");
    const [ana, bo, cy] = clients;
    cy.hashOf = (turn) => (turn >= 50 ? -1 : turn);
    host.pass(30_000);
    expect(cy.last("desync")).toEqual({
      type: "desync",
      turn: 50,
      yours: -1,
      theirs: 50,
    });
    expect(cy.frames.filter((f) => f.frame.type === "desync")).toHaveLength(1);
    expect([ana, bo].map((c) => c.last("desync"))).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("is over once most humans name the same winner", () => {
    const { host, clients } = game("Ana", "Bob", "Cyd");
    const [ana, bo, cy] = clients;
    const win = (client: FakeClient, winner: string) =>
      host.send(client, {
        type: "winner",
        winner: ["player", winner],
        stats: {},
      });
    win(ana, ana.you);
    win(bo, bo.you);
    expect(host.room.info().phase).toBe("playing");
    win(cy, ana.you);
    expect(host.room.info().phase).toBe("over");
    expect(host.join(new FakeClient("Late")).closed).toBe(closed("Over"));
    host.drop(cy);
    expect(host.join(cy).closed).toBeNull();
    host.pass(LOOK_AROUND_MS - 1);
    expect(clients.map((c) => c.closed)).toEqual([null, null, null]);
    expect(ana.turns).toHaveLength(LOOK_AROUND_MS / 100 - 1);
    host.pass(1);
    expect(clients.map((c) => c.closed)).toEqual(
      clients.map(() => closed("Over")),
    );
    expect(host.room.ended).toBe(true);
  });

  it("counts winners again when someone leaves", () => {
    const { host, clients } = game("Ana", "Bob");
    const [ana, bo] = clients;
    host.send(ana, { type: "winner", winner: ["player", ana.you], stats: {} });
    expect(host.room.info().phase).toBe("playing");
    host.drop(bo);
    expect(host.room.info().phase).toBe("over");
  });
});
