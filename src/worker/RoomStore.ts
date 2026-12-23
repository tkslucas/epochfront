import {
  type StampedIntent,
  StampedIntentSchema,
} from "@openfront/engine-api/Schemas";
import type { RoomIO } from "./Room";
import { type RoomState, RoomStateSchema } from "./RoomState";
import type { TurnRow } from "./TurnLog";

type SqlRow = Record<string, unknown>;

/** The part of a Durable Object's storage a room uses. */
export interface Storage {
  sql: {
    exec(query: string, ...values: (string | number)[]): Iterable<SqlRow>;
  };
  kv: {
    get(key: string): unknown;
    put(key: string, value: unknown): void;
  };
}

const STATE = "room";

/** A room on disk, as plain data rather than wire bytes: builds change those. */
export class RoomStore {
  /**
   * Rows still to write: none, unless storage turns them down, most likely for
   * want of quota. The game goes on, but until they fit a restart loses them.
   */
  private readonly waiting: TurnRow[] = [];

  constructor(
    private readonly storage: Storage,
    private readonly note: RoomIO["note"],
  ) {}

  create(state: RoomState): void {
    this.storage.sql.exec(
      "CREATE TABLE turns (n INTEGER PRIMARY KEY, until INTEGER NOT NULL, intents TEXT NOT NULL)",
    );
    this.storage.kv.put(STATE, state);
  }

  /** Null if there is no room, or only one another build left unreadable. */
  load(): { state: RoomState; last: TurnRow | null } | null {
    const saved = this.storage.kv.get(STATE);
    if (saved === undefined) return null;
    const state = RoomStateSchema.safeParse(saved);
    if (!state.success) {
      this.note("unreadable", { error: state.error.message });
      return null;
    }
    const rows = this.storage.sql.exec(
      "SELECT n, until, intents FROM turns ORDER BY n DESC LIMIT 1",
    );
    const [last] = [...rows].map(readRow);
    return { state: state.data, last: last ?? null };
  }

  save(state: RoomState): void {
    try {
      this.storage.kv.put(STATE, state);
    } catch (error) {
      this.note("save refused", { error: String(error) });
    }
  }

  append(row: TurnRow): void {
    this.waiting.push(row);
    try {
      // In order: a later row alone would say the missing turns were empty.
      while (this.waiting.length > 0) {
        const { n, until, intents } = this.waiting[0];
        this.storage.sql.exec(
          "INSERT INTO turns (n, until, intents) VALUES (?, ?, ?) ON CONFLICT (n) DO UPDATE SET until = excluded.until",
          n,
          until,
          JSON.stringify(intents),
        );
        this.waiting.shift();
      }
    } catch (error) {
      if (this.waiting.length > 1) return;
      this.note("turn refused", { turn: row.n, error: String(error) });
    }
  }

  rows(from: number): TurnRow[] {
    const stored = this.storage.sql.exec(
      "SELECT n, until, intents FROM turns WHERE n >= ? ORDER BY n",
      from,
    );
    const waiting = this.waiting.filter(({ n }) => n >= from);
    return [...[...stored].map(readRow), ...waiting];
  }
}

function readRow({ n, until, intents }: SqlRow): TurnRow {
  const all = JSON.parse(intents as string) as StampedIntent[];
  return {
    n: n as number,
    until: until as number,
    // One from another build may be gone from this one. All clients miss it.
    intents: all.filter((i) => StampedIntentSchema.safeParse(i).success),
  };
}
