import {
  MAX_HUMANS,
  OPEN_GAMES,
  type OpenGame,
  openGame,
  type RoomInfo,
  RoomInfoSchema,
} from "@openfront/shared/Protocol";

/** Rooms report at least every half hour, so one this quiet is gone. */
export const STALE_MS = 65 * 60_000;

export interface Listing {
  room: RoomInfo;
  /** When the room said so. */
  at: number;
}

/**
 * For a moment after a deploy, rooms still run the code before it and may say
 * things this build doesn't understand. Nobody could enter those.
 */
export const readable = (room: RoomInfo): boolean =>
  RoomInfoSchema.safeParse(room).success;

/** What the open rooms last said of themselves. */
export class RoomList {
  private readonly listings: Map<string, Listing>;

  constructor(saved: readonly Listing[] = []) {
    this.listings = new Map(
      saved
        .filter(({ room }) => readable(room))
        .map((listing) => [listing.room.id, listing]),
    );
  }

  report(room: RoomInfo, now: number): void {
    if (readable(room)) this.listings.set(room.id, { room, at: now });
  }

  /** True if it was listed. */
  drop(id: string): boolean {
    return this.listings.delete(id);
  }

  save(): Listing[] {
    return [...this.listings.values()];
  }

  /** Rooms one can walk into: first those about to start, then the busiest. */
  open(now: number): RoomInfo[] {
    const rooms: RoomInfo[] = [];
    for (const { room, at } of this.listings.values()) {
      const passed = now - at;
      if (passed >= STALE_MS) {
        this.listings.delete(room.id);
        continue;
      }
      const lobby = room.phase === "lobby";
      // Members are the seats taken, by the room's own count.
      if (room.phase === "over" || room.members.length >= MAX_HUMANS) continue;
      // A game nobody is in stands still, so it isn't worth showing.
      if (!lobby && connected(room) === 0) continue;
      rooms.push({
        ...room,
        startsIn:
          room.startsIn === null ? null : Math.max(0, room.startsIn - passed),
        elapsed: room.elapsed + (lobby ? 0 : Math.floor(passed / 1000)),
      });
    }
    return rooms.sort(
      (a, b) =>
        Number(b.phase === "lobby") - Number(a.phase === "lobby") ||
        connected(b) - connected(a),
    );
  }

  /** The open games nobody can join yet. */
  missing(now: number): OpenGame[] {
    const lobbies = this.open(now).filter(({ phase }) => phase === "lobby");
    const there = new Set(lobbies.map(({ settings }) => openGame(settings)));
    return OPEN_GAMES.filter((game) => !there.has(game));
  }
}

function connected(room: RoomInfo): number {
  return room.members.filter((member) => member.connected).length;
}
