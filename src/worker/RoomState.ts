import { PLAYER_CIVS } from "@openfront/engine-api/epoch/Civs";
import { GameStartInfoSchema, ID } from "@openfront/engine-api/Schemas";
import { RoomInfoSchema } from "@openfront/shared/Protocol";
import { z } from "zod";

const SeatSchema = z.object({
  clientID: ID,
  /** Who it belongs to. Never leaves the room. */
  token: z.string(),
  username: z.string(),
  civ: z.enum(PLAYER_CIVS).nullable(),
  /** Holds a nation, going by the turns sealed so far. */
  playing: z.boolean(),
  /** When they dropped, while they are away. */
  awaySince: z.number().nullable(),
});
export type Seat = z.infer<typeof SeatSchema>;

/** All of a room but its turns. */
export const RoomStateSchema = RoomInfoSchema.pick({
  id: true,
  name: true,
  open: true,
  phase: true,
  host: true,
  settings: true,
}).extend({
  createdAt: z.number(),
  seats: SeatSchema.array(),
  /** Set once the game starts, and the same for every client from then on. */
  start: GameStartInfoSchema.nullable(),
  startsAt: z.number().nullable(),
  closesAt: z.number().nullable(),
  emptySince: z.number().nullable(),
});
export type RoomState = z.infer<typeof RoomStateSchema>;

export type NewRoom = Pick<RoomState, "id" | "name" | "open" | "settings">;

export function newRoomState(room: NewRoom, now: number): RoomState {
  return {
    ...room,
    phase: "lobby",
    host: null,
    createdAt: now,
    seats: [],
    start: null,
    startsAt: null,
    closesAt: null,
    emptySince: now,
  };
}
