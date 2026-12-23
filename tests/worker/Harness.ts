import type {
  ClientID,
  Intent,
  StampedIntent,
  Turn,
} from "@openfront/engine-api/Schemas";
import {
  type ClientFrame,
  decodeServerFrame,
  defaultRoomSettings,
  encodeClientFrame,
  RoomClose,
  type RoomInfo,
  type ServerFrame,
  wireContext,
} from "@openfront/shared/Protocol";
import type { ZbContext } from "@openfront/zbin";
import { DatabaseSync } from "node:sqlite";
import { KEEP_MS, type Link, Room } from "src/worker/Room";
import { newRoomState } from "src/worker/RoomState";
import { RoomStore, type Storage } from "src/worker/RoomStore";

type Write =
  | { sql: string; values: (string | number)[] }
  | { key: string; value: unknown };

/** Durable Object storage on Node's SQLite. */
export class FakeStorage implements Storage {
  private readonly db = new DatabaseSync(":memory:");
  private readonly values = new Map<string, unknown>();
  refusing = false;

  constructor(private readonly onWrite: (write: Write) => void = () => {}) {}

  apply(write: Write): void {
    if ("sql" in write) this.db.prepare(write.sql).all(...write.values);
    else this.values.set(write.key, structuredClone(write.value));
  }

  private write(write: Write): void {
    if (this.refusing) throw new Error("over the daily quota");
    this.apply(write);
    this.onWrite(structuredClone(write));
  }

  sql = {
    exec: (sql: string, ...values: (string | number)[]) => {
      if (sql.startsWith("SELECT")) return this.db.prepare(sql).all(...values);
      this.write({ sql, values });
      return [];
    },
  };
  kv = {
    get: (key: string) => structuredClone(this.values.get(key)),
    put: (key: string, value: unknown) => this.write({ key, value }),
  };
}

let ids = 0;
const id = (prefix: string) => (prefix + String(++ids)).padEnd(8, "x");

/** A player's browser, down to the turns it holds. */
export class FakeClient {
  readonly token = crypto.randomUUID();
  readonly frames: { at: number; frame: ServerFrame }[] = [];
  link: (Link & { closed: number | null }) | null = null;
  closed: number | null = null;
  /** The state it reports after a turn, or null to say nothing. */
  hashOf: (turn: number) => number | null = (turn) => turn;
  /** Skips what it is sent, for games too long to keep. */
  deaf = false;
  private ctx: ZbContext | undefined;

  constructor(readonly username: string) {}

  get you(): ClientID {
    const frame = this.last("start") ?? this.last("lobby");
    return frame!.you;
  }

  last<T extends ServerFrame["type"]>(type: T) {
    const found = this.frames.findLast(({ frame }) => frame.type === type);
    return found?.frame as Extract<ServerFrame, { type: T }> | undefined;
  }

  get lobby(): RoomInfo {
    return this.last("lobby")!.room;
  }

  /** Throws if the turns it was sent don't follow each other. */
  get turns(): Turn[] {
    const turns: Turn[] = [];
    for (const { frame } of this.frames) {
      const news =
        frame.type === "start"
          ? frame.turns
          : frame.type === "turn"
            ? [frame.turn]
            : [];
      for (const turn of news) {
        if (turn.turnNumber !== turns.length) {
          throw new Error(`turn ${turn.turnNumber} after ${turns.length}`);
        }
        turns.push(turn);
      }
    }
    return turns;
  }

  get intents(): StampedIntent[] {
    return this.turns.flatMap((turn) => turn.intents);
  }

  receive(at: number, bytes: Uint8Array): void {
    if (this.deaf) return;
    const frame = decodeServerFrame(bytes, this.ctx);
    if (frame.type === "start") this.ctx = wireContext(frame.info.players);
    this.frames.push({ at, frame });
  }

  encode(frame: ClientFrame): Uint8Array {
    return encodeClientFrame(frame, this.ctx);
  }
}

/** Runs a room the way RoomObject does, on a clock the test holds. */
export class Host {
  now = 1_000_000;
  /** Every write and every send, in order: a crash keeps some first part. */
  readonly journal: (Write | "send")[] = [];
  /** Journal lengths between events: writes within one land together. */
  readonly commits: number[] = [];
  readonly notes: string[] = [];
  readonly clients = new Set<FakeClient>();
  storage: FakeStorage;
  room: Room;
  alarmAt: number | null = null;
  private timerAt: number | null = null;

  constructor(open: boolean) {
    this.storage = new FakeStorage((write) => this.journal.push(write));
    const settings = defaultRoomSettings(7);
    const state = newRoomState(
      { id: id("room"), name: "Test", open, settings },
      this.now,
    );
    this.store().create(state);
    this.room = new Room(state, this.io());
    this.settle();
  }

  private store(): RoomStore {
    return new RoomStore(this.storage, (event) => this.notes.push(event));
  }

  private io() {
    const store = this.store();
    return {
      now: () => this.now,
      newID: () => id("c"),
      save: store.save.bind(store),
      append: store.append.bind(store),
      rows: store.rows.bind(store),
      note: (event: string) => void this.notes.push(event),
    };
  }

  private settle(): void {
    this.commits.push(this.journal.length);
    const wait = this.room.wait();
    this.timerAt = wait === null ? null : this.now + wait;
    this.alarmAt = this.room.deadline() ?? this.alarmAt ?? this.now + KEEP_MS;
  }

  /** `civ` and `have` as a client would send them. */
  join(
    client: FakeClient,
    options: Partial<ClientFrame & { type: "join" }> = {},
  ) {
    const link = {
      clientID: null,
      closed: null as number | null,
      send: (bytes: Uint8Array) => {
        this.journal.push("send");
        client.receive(this.journal.length, bytes);
      },
      close: (code: number) => {
        link.closed ??= code;
        if (client.link === link) client.closed = code;
      },
    };
    client.link = link;
    client.closed = null;
    this.clients.add(client);
    this.send(client, {
      type: "join",
      token: client.token,
      username: client.username,
      civ: null,
      have: client.turns.length,
      ...options,
    });
    return client;
  }

  send(client: FakeClient, frame: ClientFrame): void {
    this.room.receive(client.link!, client.encode(frame));
    this.settle();
  }

  intent(client: FakeClient, intent: Intent): void {
    this.send(client, { type: "intent", intent });
  }

  drop(client: FakeClient): void {
    this.room.leave(client.link!);
    client.link = null;
    this.settle();
  }

  /** Lets time pass, with `late` ms on every timer. */
  pass(ms: number, late = 0): void {
    const end = this.now + ms;
    for (;;) {
      const next = Math.min(
        this.timerAt === null ? Infinity : this.timerAt + late,
        this.alarmAt ?? Infinity,
      );
      if (next > end || this.room.ended) break;
      this.now = Math.max(this.now, next);
      if (this.alarmAt !== null && this.now >= this.alarmAt) {
        this.alarmAt = null;
        this.room.wake();
      } else {
        this.room.tick();
        this.reportHashes();
      }
      this.settle();
    }
    this.now = end;
  }

  /** A long, uneventful game; the client can't tell its turns afterwards. */
  passLong(client: FakeClient, minutes: number): void {
    client.deaf = true;
    for (let half = 0; half < minutes * 2; half++) {
      this.send(client, { type: "ping", at: half });
      this.pass(30_000);
    }
    client.deaf = false;
  }

  private reportHashes(): void {
    for (const client of this.clients) {
      const frame = client.frames.at(-1)?.frame;
      if (client.link === null || client.closed !== null) continue;
      if (frame?.type !== "turn" || frame.turn.turnNumber % 10 !== 0) continue;
      const turn = frame.turn.turnNumber;
      const hash = client.hashOf(turn);
      if (hash !== null) this.send(client, { type: "hash", turn, hash });
    }
  }

  /** Hibernation: memory goes, sockets stay. */
  sleep(): void {
    const { state, last } = this.store().load()!;
    const links = [...this.clients].flatMap(({ link }) =>
      link !== null && link.closed === null ? [link] : [],
    );
    this.room = new Room(state, this.io(), last, links);
  }

  /** The machine dies having made only the first `kept` writes and sends. */
  crash(kept = this.journal.length): void {
    this.journal.length = kept;
    while (this.commits.at(-1)! > kept) this.commits.pop();
    this.storage = new FakeStorage((write) => this.journal.push(write));
    for (const write of this.journal) {
      if (write !== "send") this.storage.apply(write);
    }
    for (const client of this.clients) {
      const arrived = client.frames.filter(({ at }) => at <= kept);
      client.frames.splice(0, Infinity, ...arrived);
      client.link = null;
    }
    const { state, last } = this.store().load()!;
    this.room = new Room(state, this.io(), last);
    this.settle();
  }

  writes(from = 0): number {
    return this.journal.slice(from).filter((entry) => entry !== "send").length;
  }
}

export const closed = (code: keyof typeof RoomClose) => RoomClose[code];

export const attack = {
  type: "attack",
  targetID: null,
  troops: 12.5,
} satisfies Intent;
