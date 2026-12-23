import { defaultRoomSettings, type RoomInfo } from "@openfront/shared/Protocol";
import { DurableObject } from "cloudflare:workers";
import { newID, newSeed } from "./Ids";
import { type Listing, RoomList } from "./RoomList";

const LISTINGS = "rooms";
const DAY_MS = 24 * 60 * 60_000;

/** For open rooms; private ones are named by whoever makes them. */
const NAMES = [
  "The amber coast",
  "Nine rivers",
  "Salt and cedar",
  "The long shore",
  "Two crowns",
  "The quiet sea",
  "Red hills",
  "The far meadow",
  "Seven harbors",
  "The old road",
  "Winter wheat",
  "The glass bay",
  "Stone and tide",
  "The high pass",
  "Morning isles",
  "The iron valley",
];

/**
 * The open rooms, with one always in its lobby. Each build has its own, since
 * its clients can only join its rooms.
 */
export class DirectoryObject extends DurableObject<Env> {
  private readonly list: RoomList;
  private opening: Promise<void> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.list = new RoomList(ctx.storage.kv.get<Listing[]>(LISTINGS));
  }

  async rooms(): Promise<RoomInfo[]> {
    await this.keepLobby();
    return this.list.open(Date.now());
  }

  report(room: RoomInfo): void {
    this.list.report(room, Date.now());
    this.save();
    // So its successor is there before anyone asks.
    if (room.phase !== "lobby") this.ctx.waitUntil(this.keepLobby());
  }

  drop(id: string): void {
    if (this.list.drop(id)) this.save();
  }

  /** The directory of a build nobody uses anymore cleans up after itself. */
  override async alarm(): Promise<void> {
    const { storage } = this.ctx;
    if (this.list.open(Date.now()).length === 0) await storage.deleteAll();
    else await storage.setAlarm(Date.now() + DAY_MS);
  }

  private async keepLobby(): Promise<void> {
    if (this.list.hasLobby(Date.now())) return;
    this.opening ??= this.openRoom()
      // The rest of the list still stands.
      .catch((error) => log("no lobby", error))
      .finally(() => (this.opening = null));
    await this.opening;
  }

  private async openRoom(): Promise<void> {
    const id = newID();
    const seed = newSeed();
    const room = await this.env.ROOMS.getByName(id).create({
      id,
      open: true,
      name: NAMES[seed % NAMES.length],
      settings: defaultRoomSettings(seed),
    });
    if (room !== null) this.list.report(room, Date.now());
    this.save();
    const { storage } = this.ctx;
    if ((await storage.getAlarm()) === null) {
      await storage.setAlarm(Date.now() + DAY_MS);
    }
  }

  private save(): void {
    try {
      this.ctx.storage.kv.put(LISTINGS, this.list.save());
    } catch (error) {
      // Most likely out of quota: the list lives on in memory.
      log("list refused", error);
    }
  }
}

function log(event: string, error: unknown): void {
  console.error(JSON.stringify({ event, error: String(error) }));
}

export function directory(env: Env): DurableObjectStub<DirectoryObject> {
  return env.DIRECTORY.getByName(env.BUILD);
}
