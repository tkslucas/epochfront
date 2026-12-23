import { GameType } from "@openfront/engine-api/game/GameTypes";
import type {
  ClientID,
  Intent,
  StampedIntent,
} from "@openfront/engine-api/Schemas";
import {
  type ClientFrame,
  decodeClientFrame,
  encodeServerFrame,
  MAX_HUMANS,
  RoomClose,
  type RoomInfo,
  type ServerFrame,
  toGameConfig,
  wireContext,
} from "@openfront/shared/Protocol";
import type { ZbContext } from "@openfront/zbin";
import { Bucket } from "./Bucket";
import { Desync, type Verdict } from "./Desync";
import { Pace } from "./Pace";
import type { RoomState, Seat } from "./RoomState";
import { TurnLog, type TurnRow } from "./TurnLog";

/** Everyone who ever joined one game, so its state stays small. */
const MAX_SEATS = 64;

export const COUNTDOWN_MS = 20_000;
/** What someone who has just arrived gets at the least. */
export const ARRIVAL_MS = 8_000;
/** A reload shouldn't cost a seat in the lobby. */
export const LOBBY_GRACE_MS = 10_000;
export const ABANDON_MS = 60_000;
/** Clients in a game report a hash every second. */
export const SILENT_MS = 60_000;
/** How long the board stays up once the game is won. */
export const LOOK_AROUND_MS = 180_000;
/** How long an empty room is kept. */
export const KEEP_MS = 30 * 60_000;

const HASH_EVERY = 10;
/** Turns clients get to report a hash before it is judged. */
const JUDGE_AFTER = 100;

const MAX_FRAME_BYTES = 64 * 1024;
const MAX_INTENT_BYTES = 2000;
/** Rows are the scarcest free quota (100K a day), and orders cost one a turn. */
const WRITES = { burst: 60, perSecond: 3 };

/** Only the room may give these, or they belong to OpenFront's lobbies. */
const NOT_FROM_CLIENTS: ReadonlySet<Intent["type"]> = new Set([
  "mark_disconnected",
  "takeover",
  "abandon",
  "kick_player",
  "update_game_config",
  "toggle_game_start_timer",
  "set_lobby_scenario",
  "set_lobby_map",
  "crowd_control",
  "toggle_pause",
]);

/** A client's connection. */
export interface Link {
  /** Null until they join. Outlives hibernation. */
  clientID: ClientID | null;
  send(bytes: Uint8Array<ArrayBuffer>): void;
  close(code: number): void;
}

/**
 * Where a room runs. Nothing sent after a write may leave before that write is
 * durable: a crash must not undo what a client has seen.
 */
export interface RoomIO {
  now(): number;
  newID(): ClientID;
  save(state: RoomState): void;
  append(row: TurnRow): void;
  /** Stored rows from turn `from` on. */
  rows(from: number): TurnRow[];
  note(event: string, detail: Record<string, unknown>): void;
}

type Frame<T extends ClientFrame["type"]> = Extract<ClientFrame, { type: T }>;

interface Meter {
  heard: number;
  frames: Bucket;
  intents: Bucket;
  changes: Bucket;
}

/** One room, from its lobby to the end of its game. It relays, never simulates. */
export class Room {
  /** Grows whenever what the home page shows of the room changes. */
  revision = 0;
  /** Nothing is left to keep. */
  ended = false;

  private readonly links = new Map<ClientID, Link>();
  private readonly meters = new WeakMap<Link, Meter>();
  private readonly log: TurnLog;
  private readonly desync = new Desync();
  /** Clients told they are out of sync, until they rejoin. */
  private readonly told = new Set<ClientID>();
  private readonly winners = new Map<ClientID, string>();
  private readonly writes: Bucket;
  /** The beat, while there is a game and someone to play it. */
  private pace: Pace | null = null;
  private orders: StampedIntent[] = [];
  /** The room's own orders go out in the very next turn. */
  private urgent = false;
  private wire: ZbContext | undefined;

  constructor(
    private readonly state: RoomState,
    private readonly io: RoomIO,
    last: TurnRow | null = null,
    links: Iterable<Link> = [],
  ) {
    const now = io.now();
    this.writes = new Bucket(WRITES.burst, WRITES.perSecond, now);
    this.log = new TurnLog(last);
    if (state.start !== null) this.wire = wireContext(state.start.players);
    for (const link of links) {
      if (link.clientID !== null) this.links.set(link.clientID, link);
    }
    for (const seat of state.seats) {
      if (!this.links.has(seat.clientID)) seat.awaySince ??= now;
    }
  }

  info(): RoomInfo {
    const s = this.state;
    return {
      id: s.id,
      name: s.name,
      open: s.open,
      phase: s.phase,
      host: s.host,
      settings: s.settings,
      members: s.seats
        .filter((seat) => s.phase === "lobby" || this.present(seat))
        .map(({ clientID, username, civ }) => ({
          clientID,
          username,
          civ,
          connected: this.links.has(clientID),
        })),
      startsIn:
        s.startsAt === null ? null : Math.max(0, s.startsAt - this.io.now()),
      elapsed: Math.floor(this.log.next / 10),
    };
  }

  /** Milliseconds to the next turn, or null when nothing is running. */
  wait(): number | null {
    return this.pace?.wait(this.io.now()) ?? null;
  }

  /** When `wake` must be called next, or null when there is no hurry. */
  deadline(): number | null {
    const s = this.state;
    const times = [s.startsAt, s.closesAt];
    if (s.emptySince !== null) times.push(s.emptySince + KEEP_MS);
    if (s.phase === "lobby") {
      for (const { awaySince } of s.seats) {
        if (awaySince !== null) times.push(awaySince + LOBBY_GRACE_MS);
      }
    }
    const set = times.filter((time) => time !== null);
    return set.length === 0 ? null : Math.min(...set);
  }

  /** Does whatever is due outside of turns. */
  wake(): void {
    const s = this.state;
    const now = this.io.now();
    // Still here: the directory forgets rooms it hasn't heard of in a while.
    this.revision++;
    if (this.links.size === 0 && s.emptySince === null) {
      // It died with people in it, and none of them came back.
      s.emptySince = now;
      s.startsAt = null;
      this.io.save(s);
    }
    const empty = s.emptySince !== null && now - s.emptySince >= KEEP_MS;
    if (empty || (s.closesAt !== null && now >= s.closesAt)) return this.end();
    if (s.phase !== "lobby") return;
    const seats = s.seats.filter(
      ({ awaySince }) => awaySince === null || now - awaySince < LOBBY_GRACE_MS,
    );
    if (seats.length < s.seats.length) {
      s.seats = seats;
      if (!seats.some((seat) => seat.clientID === s.host)) {
        const next = seats.find((seat) => seat.awaySince === null) ?? seats[0];
        s.host = next?.clientID ?? null;
      }
      this.lobbyChanged();
    }
    if (s.startsAt !== null && now >= s.startsAt) this.begin();
  }

  receive(link: Link, bytes: Uint8Array): void {
    const now = this.io.now();
    const meter = this.meter(link);
    meter.heard = now;
    if (!meter.frames.take(now) || bytes.length > MAX_FRAME_BYTES) {
      return this.kick(link, RoomClose.Bad);
    }
    let frame: ClientFrame;
    try {
      frame = decodeClientFrame(bytes, this.wire);
    } catch {
      return this.kick(link, RoomClose.Bad);
    }
    const id = link.clientID;
    if (id === null) {
      if (frame.type === "join") this.join(link, frame);
      else this.kick(link, RoomClose.Bad);
      return;
    }
    switch (frame.type) {
      case "join":
        return this.kick(link, RoomClose.Bad);
      case "ping":
        return link.send(encodeServerFrame({ type: "pong", at: frame.at }));
      case "intent": {
        const allowed =
          this.pace !== null &&
          !NOT_FROM_CLIENTS.has(frame.intent.type) &&
          bytes.length <= MAX_INTENT_BYTES &&
          meter.intents.take(now);
        if (!allowed) return;
        // Stored as JSON, which has no -0: what is sent live must match it.
        const intent = JSON.parse(JSON.stringify(frame.intent)) as Intent;
        this.orders.push({ ...intent, clientID: id });
        return;
      }
      case "hash": {
        if (frame.turn % HASH_EVERY !== 0 || frame.turn >= this.log.next)
          return;
        const verdict = this.desync.report(id, frame.turn, frame.hash);
        if (verdict !== null) this.tell(verdict);
        return;
      }
      case "winner":
        if (this.state.phase !== "playing" || !frame.winner) return;
        this.winners.set(id, JSON.stringify(frame.winner));
        return this.countWinners();
      case "civ":
      case "settings":
      case "begin":
        if (this.state.phase !== "lobby") return;
        if (!meter.changes.take(now) || !this.change(id, frame)) {
          this.sendLobby(id, link);
        }
    }
  }

  /** A connection ended. */
  leave(link: Link): void {
    const id = link.clientID;
    if (id === null || this.links.get(id) !== link) return;
    this.links.delete(id);
    this.revision++;
    const s = this.state;
    const now = this.io.now();
    const seat = this.seat(id);
    if (seat) seat.awaySince = now;
    if (this.links.size === 0) {
      s.emptySince = now;
      s.startsAt = null;
      if (this.pace !== null) this.rest();
    }
    if (s.phase === "lobby") this.lobbyChanged();
    else this.countWinners();
  }

  /** Plays the turns that are due. */
  tick(): void {
    const now = this.io.now();
    let due = this.pace?.take(now) ?? 0;
    for (; due > 0 && this.pace !== null; due--) this.play(now);
  }

  private play(now: number): void {
    for (const seat of this.state.seats) {
      if (!seat.playing || seat.awaySince === null) continue;
      if (now - seat.awaySince >= ABANDON_MS) {
        this.order({ type: "abandon", clientID: seat.clientID });
      }
    }
    const paid = this.orders.length > 0 && this.writes.take(now);
    const intents = paid || this.urgent ? this.orders : [];
    if (intents === this.orders) this.orders = [];
    this.urgent = false;

    const { turn, row } = this.log.seal(intents);
    let reseated = false;
    for (const { type, clientID } of intents) {
      if (type !== "takeover" && type !== "abandon") continue;
      const seat = this.seat(clientID);
      if (seat) seat.playing = type === "takeover";
      reseated = true;
    }
    if (reseated) {
      this.revision++;
      this.io.save(this.state);
    }
    if (row !== null) this.io.append(row);
    this.broadcast({ type: "turn", turn });

    if (turn.turnNumber % HASH_EVERY !== 0) return;
    for (const v of this.desync.settle(turn.turnNumber - JUDGE_AFTER)) {
      this.tell(v);
    }
    // A closed laptop lid can take minutes to show as a closed socket.
    for (const link of [...this.links.values()]) {
      if (now - this.meter(link).heard >= SILENT_MS) this.kick(link, 1001);
    }
  }

  private join(link: Link, frame: Frame<"join">): void {
    const s = this.state;
    let seat = s.seats.find(({ token }) => token === frame.token);
    const isNew = seat === undefined;
    if (isNew && s.phase === "over") return this.kick(link, RoomClose.Over);
    if (seat === undefined || !(s.phase === "lobby" || this.present(seat))) {
      const humans = s.seats.filter(
        (other) => s.phase === "lobby" || this.present(other),
      );
      if (
        humans.length >= MAX_HUMANS ||
        (isNew && s.seats.length >= MAX_SEATS)
      ) {
        return this.kick(link, RoomClose.Full);
      }
    }
    // It holds turns this room never kept, so its game can't be this one.
    if (frame.have > this.log.next) return this.kick(link, RoomClose.Bad);

    if (seat === undefined) {
      seat = {
        clientID: this.io.newID(),
        token: frame.token,
        username: frame.username,
        civ: null,
        playing: false,
        awaySince: null,
      };
      s.seats.push(seat);
    }
    const id = seat.clientID;
    const replaced = this.links.get(id);
    if (replaced !== undefined) {
      replaced.clientID = null;
      replaced.close(RoomClose.Replaced);
    }
    link.clientID = id;
    this.links.set(id, link);
    this.told.delete(id);
    this.revision++;
    seat.awaySince = null;
    if (!seat.playing) seat.username = frame.username;
    s.emptySince = null;
    if (s.phase === "lobby") this.enterLobby(seat, frame, isNew);
    else this.enterGame(link, seat, frame.have, isNew);
  }

  private enterLobby(seat: Seat, frame: Frame<"join">, isNew: boolean): void {
    const s = this.state;
    if (frame.civ !== null && this.isFree(frame.civ, seat)) {
      seat.civ = frame.civ;
    }
    s.host ??= seat.clientID;
    if (s.open) {
      const now = this.io.now();
      if (s.startsAt === null) s.startsAt = now + COUNTDOWN_MS;
      else if (isNew) s.startsAt = Math.max(s.startsAt, now + ARRIVAL_MS);
    }
    this.lobbyChanged();
  }

  private enterGame(
    link: Link,
    seat: Seat,
    have: number,
    isNew: boolean,
  ): void {
    const s = this.state;
    if (this.pace === null) {
      const now = this.io.now();
      this.pace = new Pace(now);
      // Being away counts only while the game runs.
      for (const other of s.seats)
        if (other.awaySince !== null) other.awaySince = now;
      this.io.save(s);
    } else if (isNew) {
      this.io.save(s);
    }
    link.send(
      encodeServerFrame({
        type: "start",
        you: seat.clientID,
        info: s.start!,
        turns: this.log.since(have, this.io.rows(have)),
      }),
    );
    if (!seat.playing) {
      const { username, clientID } = seat;
      this.order({ type: "takeover", username, clientID });
    }
  }

  /** False when it isn't theirs to change, or can't be. */
  private change(
    id: ClientID,
    frame: Frame<"civ" | "settings" | "begin">,
  ): boolean {
    const s = this.state;
    if (frame.type === "civ") {
      const seat = this.seat(id);
      if (!seat || (frame.civ !== null && !this.isFree(frame.civ, seat))) {
        return false;
      }
      seat.civ = frame.civ;
    } else {
      if (id !== s.host) return false;
      if (frame.type === "begin") {
        this.begin();
        return true;
      }
      s.settings = frame.settings;
      this.revision++;
    }
    this.lobbyChanged();
    return true;
  }

  private begin(): void {
    const s = this.state;
    const now = this.io.now();
    s.phase = "playing";
    s.startsAt = null;
    s.start = {
      gameID: s.id,
      lobbyCreatedAt: s.createdAt,
      config: toGameConfig(
        s.settings,
        s.open ? GameType.Public : GameType.Private,
      ),
      players: s.seats.map(({ clientID, username, civ }) => ({
        clientID,
        username,
        clanTag: null,
        ...(civ !== null && { civ }),
      })),
    };
    for (const seat of s.seats) seat.playing = true;
    this.wire = wireContext(s.start.players);
    this.pace = new Pace(now);
    this.revision++;
    this.io.save(s);
    for (const [you, link] of this.links) {
      this.meter(link).heard = now;
      const frame: ServerFrame = {
        type: "start",
        you,
        info: s.start,
        turns: [],
      };
      link.send(encodeServerFrame(frame));
    }
    this.io.note("started", { players: s.seats.length, open: s.open });
  }

  /** Nobody is left to play for: the game freezes where it is. */
  private rest(): void {
    this.pace = null;
    this.orders = [];
    this.urgent = false;
    const row = this.log.rest();
    if (row !== null) this.io.append(row);
    this.io.save(this.state);
  }

  private end(): void {
    this.ended = true;
    this.pace = null;
    for (const link of this.links.values()) link.close(RoomClose.Over);
    this.links.clear();
    this.io.note("ended", { phase: this.state.phase, turns: this.log.next });
  }

  private countWinners(): void {
    const s = this.state;
    if (s.phase !== "playing") return;
    const votes = new Map<string, number>();
    for (const id of this.links.keys()) {
      const winner = this.winners.get(id);
      if (winner !== undefined) votes.set(winner, (votes.get(winner) ?? 0) + 1);
    }
    for (const [winner, count] of votes) {
      if (count * 2 <= this.links.size) continue;
      s.phase = "over";
      s.closesAt = this.io.now() + LOOK_AROUND_MS;
      this.revision++;
      this.io.save(s);
      this.io.note("won", { winner, turns: this.log.next });
    }
  }

  /** The room's own order. */
  private order(intent: StampedIntent): void {
    this.orders.push(intent);
    this.urgent = true;
  }

  private tell({ client, ...verdict }: Verdict): void {
    const link = this.links.get(client);
    if (link === undefined || this.told.has(client)) return;
    this.told.add(client);
    link.send(encodeServerFrame({ type: "desync", ...verdict }));
    this.io.note("desync", { client, ...verdict });
  }

  private lobbyChanged(): void {
    this.io.save(this.state);
    for (const [id, link] of this.links) this.sendLobby(id, link);
  }

  private sendLobby(you: ClientID, link: Link): void {
    link.send(encodeServerFrame({ type: "lobby", you, room: this.info() }));
  }

  private broadcast(frame: ServerFrame): void {
    const bytes = encodeServerFrame(frame, this.wire);
    for (const link of this.links.values()) link.send(bytes);
  }

  private kick(link: Link, code: number): void {
    link.close(code);
    this.leave(link);
  }

  private seat(id: ClientID): Seat | undefined {
    return this.state.seats.find(({ clientID }) => clientID === id);
  }

  private present(seat: Seat): boolean {
    return seat.playing || this.links.has(seat.clientID);
  }

  private isFree(civ: NonNullable<Seat["civ"]>, seat: Seat): boolean {
    return this.state.seats.every(
      (other) => other === seat || other.civ !== civ,
    );
  }

  private meter(link: Link): Meter {
    let meter = this.meters.get(link);
    if (meter === undefined) {
      const now = this.io.now();
      meter = {
        heard: now,
        // Catching up sends hashes by the hundred.
        frames: new Bucket(20_000, 50, now),
        intents: new Bucket(30, 5, now),
        changes: new Bucket(10, 1, now),
      };
      this.meters.set(link, meter);
    }
    return meter;
  }
}
