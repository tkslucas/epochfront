import { customAlphabet } from "nanoid";

/** For rooms and players. No lookalikes: people read these out loud. */
export const newID = customAlphabet(
  "123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ",
  8,
);

/** For a generated world. */
export function newSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
