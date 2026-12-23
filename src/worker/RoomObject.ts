import { RoomClose, type RoomInfo } from "@openfront/shared/Protocol";
import { DurableObject } from "cloudflare:workers";
import { directory } from "./DirectoryObject";
import { newID, newSeed } from "./Ids";
import { KEEP_MS, type Link, Room, type RoomIO } from "./Room";
import { type NewRoom, newRoomState } from "./RoomState";
import { RoomStore } from "./RoomStore";

/** Says which build the Worker in front runs; clients can't set it. */
export const WORKER_BUILD = "x-worker-build";
const RESTARTED_FOR = "restarted for";
const NEXT = "next";

/** Runs one `Room`: its sockets, storage, timer and alarm. */
export class RoomObject extends DurableObject<Env> {
  private room: Room | null = null;
  private readonly store: RoomStore;
  private readonly io: RoomIO;
  private readonly links = new WeakMap<WebSocket, SocketLink>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private alarmAt: number | null = null;
  private reported = 0;
  /** Reports go one at a time: a late one must not undo a newer one. */
  private reporting: Promise<void> = Promise.resolve();
  private following: Promise<string> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const note: RoomIO["note"] = (event, detail) =>
      console.log(JSON.stringify({ event, room: ctx.id.name, ...detail }));
    const store = new RoomStore(ctx.storage, note);
    this.store = store;
    this.io = {
      now: () => Date.now(),
      newID,
      save: (state) => store.save(state),
      append: (row) => store.append(row),
      rows: (from) => store.rows(from),
      note,
    };
    void ctx.blockConcurrencyWhile(() => this.restore());
  }

  /** Null if there already is one by that name. */
  create(room: NewRoom): RoomInfo | null {
    if (this.room !== null) return null;
    const state = newRoomState(room, Date.now());
    this.store.create(state);
    this.room = new Room(state, this.io);
    this.settle();
    return this.room.info();
  }

  info(): RoomInfo | null {
    return this.room?.info() ?? null;
  }

  /** Where its players go to play again: the same room for all of them. */
  async next(): Promise<string | null> {
    if (this.room === null) return null;
    this.following ??= this.follow(this.room.info()).finally(() => {
      this.following = null;
    });
    return this.following;
  }

  /** A client's socket on its way in. */
  override async fetch(request: Request): Promise<Response> {
    const build = new URL(request.url).searchParams.get("b");
    const { 0: client, 1: server } = new WebSocketPair();
    if (this.room === null) {
      refuse(server, RoomClose.Over);
      this.quietly(directory(this.env).drop(this.ctx.id.name!));
    } else if (build !== this.env.BUILD) {
      const latest = request.headers.get(WORKER_BUILD);
      if (latest !== null && build === latest) await this.update(latest);
      refuse(server, RoomClose.Version);
    } else {
      this.ctx.acceptWebSocket(server);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): void {
    const link = this.link(ws);
    if (this.room === null) return link.close(RoomClose.Over);
    if (typeof data === "string") return link.close(RoomClose.Bad);
    this.run((room) => room.receive(link, new Uint8Array(data)));
  }

  override webSocketClose(ws: WebSocket): void {
    this.run((room) => room.leave(this.link(ws)));
    // Sockets that can hibernate don't answer a close by themselves.
    ws.close();
  }

  override webSocketError(ws: WebSocket): void {
    this.run((room) => room.leave(this.link(ws)));
  }

  override async alarm(): Promise<void> {
    this.alarmAt = null;
    this.run((room) => room.wake());
    // Failing here has the alarm tried again.
    if (this.room === null || this.room.ended) await this.forget();
  }

  private async follow({ name, settings }: RoomInfo): Promise<string> {
    const { kv } = this.ctx.storage;
    const rooms = this.env.ROOMS;
    const made = kv.get<string>(NEXT);
    if (made !== undefined && (await rooms.getByName(made).info()) !== null) {
      return made;
    }
    const id = newID();
    const world = { ...settings.world, seed: newSeed() };
    await rooms
      .getByName(id)
      .create({ id, open: false, name, settings: { ...settings, world } });
    kv.put(NEXT, id);
    return id;
  }

  private async restore(): Promise<void> {
    this.alarmAt = await this.ctx.storage.getAlarm();
    const saved = this.store.load();
    if (saved === null) return;
    const links: Link[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const link = this.link(ws);
      if (saved.state.phase === "lobby") links.push(link);
      // It may have missed turns, so it comes back and says what it has.
      else if (link.clientID !== null) link.close(1012);
    }
    this.room = new Room(saved.state, this.io, saved.last, links);
    const { phase, elapsed } = this.room.info();
    this.io.note("restored", { phase, elapsed });
  }

  /** Any error is a bug: starting over from disk is always consistent. */
  private run(event: (room: Room) => void): void {
    if (this.room === null) return;
    try {
      event(this.room);
      this.settle();
    } catch (error) {
      const stack = error instanceof Error ? error.stack : String(error);
      this.io.note("crashed", { error: stack });
      this.ctx.abort("room crashed");
    }
  }

  /** Lines up the turn timer, the alarm and the directory with the room. */
  private settle(): void {
    const { room } = this;
    if (room === null || room.ended) return;

    const wait = room.wait();
    if (wait !== null) {
      this.timer ??= setTimeout(() => {
        this.timer = null;
        this.run((r) => r.tick());
      }, wait);
    } else if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    // There is always one, so a room that dies unseen still gets cleaned up.
    const at = room.deadline() ?? this.alarmAt ?? Date.now() + KEEP_MS;
    if (at !== this.alarmAt) {
      this.alarmAt = at;
      this.quietly(this.ctx.storage.setAlarm(at));
    }

    if (room.revision !== this.reported) {
      this.reported = room.revision;
      const info = room.info();
      if (info.open) this.report(info);
    }
  }

  private async forget(): Promise<void> {
    this.room = null;
    if (this.timer !== null) clearTimeout(this.timer);
    for (const ws of this.ctx.getWebSockets()) {
      this.link(ws).close(RoomClose.Over);
    }
    await this.ctx.storage.deleteAll();
    await this.reporting;
    await directory(this.env).drop(this.ctx.id.name!);
  }

  private report(info: RoomInfo): void {
    this.reporting = this.reporting
      .then(() => directory(this.env).report(info))
      .catch((error) => this.io.note("failed", { error: String(error) }));
    this.ctx.waitUntil(this.reporting);
  }

  /**
   * A deploy lets rooms finish on the code they have. One player on the new
   * build is reason to move, once: a second time, it isn't out here yet.
   */
  private async update(build: string): Promise<void> {
    const { storage } = this.ctx;
    if (this.room === null || storage.kv.get(RESTARTED_FOR) === build) return;
    storage.kv.put(RESTARTED_FOR, build);
    await storage.sync();
    this.ctx.abort(`moving to build ${build}`);
  }

  private quietly(work: Promise<unknown>): void {
    this.ctx.waitUntil(
      work.catch((error) => this.io.note("failed", { error: String(error) })),
    );
  }

  private link(ws: WebSocket): SocketLink {
    let link = this.links.get(ws);
    if (link === undefined) this.links.set(ws, (link = new SocketLink(ws)));
    return link;
  }
}

class SocketLink implements Link {
  private id: string | null;

  constructor(private readonly ws: WebSocket) {
    this.id = ws.deserializeAttachment() as string | null;
  }

  get clientID(): string | null {
    return this.id;
  }

  set clientID(id: string | null) {
    this.id = id;
    this.ws.serializeAttachment(id);
  }

  send(bytes: Uint8Array<ArrayBuffer>): void {
    // Closing sockets throw; the room hears of the close in its own time.
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(bytes);
  }

  close(code: number): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.close(code);
  }
}

function refuse(ws: WebSocket, code: number): void {
  ws.accept();
  ws.close(code);
}
