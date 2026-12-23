import {
  defaultRoomSettings,
  OPEN_GAMES,
  openGame,
  openSettings,
  type RoomInfo,
  type RoomSettings,
  RoomSettingsSchema,
} from "@openfront/shared/Protocol";
import { RoomList, STALE_MS } from "src/worker/RoomList";
import { describe, expect, it } from "vitest";

/** Ids are eight letters or more: "busy" is short for "busy0000". */
const long = (id: string) => id.padEnd(8, "0");

function room(id: string, people: number, more: Partial<RoomInfo> = {}) {
  const members = Array.from({ length: people }, (_, i) => ({
    clientID: `player${10 + i}`,
    username: `Player ${i}`,
    civ: null,
    connected: true,
  }));
  return {
    id: long(id),
    name: id,
    open: true,
    phase: "playing",
    host: null,
    settings: defaultRoomSettings(1),
    members,
    startsIn: null,
    elapsed: 60,
    ...more,
  } satisfies RoomInfo;
}

const ids = (list: RoomList, now = 0) => list.open(now).map(({ name }) => name);

describe("RoomList", () => {
  it("shows rooms one can join, the lobby first", () => {
    const list = new RoomList();
    list.report(room("quiet", 1), 0);
    list.report(room("busy", 5), 0);
    list.report(room("full", 12), 0);
    const held = room("held", 12);
    held.members[0].connected = false;
    list.report(held, 0);
    const deserted = room("deserted", 1);
    deserted.members[0].connected = false;
    list.report(deserted, 0);
    list.report(room("won", 3, { phase: "over" }), 0);
    expect(list.missing(0)).toEqual([0, 1, 2]);
    list.report(room("lobby", 0, { phase: "lobby", elapsed: 0 }), 0);
    expect(ids(list)).toEqual(["lobby", "busy", "quiet"]);
    expect(list.missing(0)).toEqual([1, 2]);
    list.report(room("lobby", 12, { phase: "lobby" }), 0);
    expect(list.missing(0)).toEqual([0, 1, 2]);
  });

  it("forgets rooms of a build before this one", () => {
    const old: Partial<RoomSettings> = defaultRoomSettings(1);
    delete old.twists;
    const settings = { ...old, fog: true } as unknown as RoomInfo["settings"];
    const stale = room("staleold", 0, { phase: "lobby", settings });
    const fresh = room("freshnew", 0, { phase: "lobby" });
    const saved = [stale, fresh].map((r) => ({ room: r, at: 0 }));
    const list = new RoomList(saved);
    expect(ids(list)).toEqual(["freshnew"]);
    list.report(stale, 0);
    expect(ids(list)).toEqual(["freshnew"]);
  });

  it("always offers three kinds of game", () => {
    const list = new RoomList();
    for (const game of OPEN_GAMES) {
      for (let seed = 0; seed < 40; seed++) {
        const settings = RoomSettingsSchema.parse(openSettings(game, seed));
        expect(openGame(settings)).toBe(game);
      }
      const settings = openSettings(game, 7);
      list.report(room(`lobby${game}`, 0, { phase: "lobby", settings }), 0);
      expect(list.missing(0)).toEqual(OPEN_GAMES.slice(game + 1));
    }
  });

  it("keeps clocks running between reports", () => {
    const list = new RoomList();
    list.report(room("lobby", 1, { phase: "lobby", startsIn: 9000 }), 1000);
    list.report(room("game", 1), 1000);
    const [lobby, game] = list.open(6500);
    expect(lobby).toMatchObject({ startsIn: 3500 });
    expect(game).toMatchObject({ elapsed: 65 });
    expect(list.open(60_000)[0].startsIn).toBe(0);
  });

  it("forgets rooms that say they are gone, or say nothing", () => {
    const list = new RoomList();
    list.report(room("here", 1), 0);
    list.report(room("gone", 1), 0);
    expect(list.drop(long("gone"))).toBe(true);
    expect(list.drop(long("gone"))).toBe(false);
    const saved = new RoomList(list.save());
    expect(ids(saved, STALE_MS - 1)).toEqual(["here"]);
    expect(ids(saved, STALE_MS)).toEqual([]);
    expect(saved.save()).toEqual([]);
  });
});
