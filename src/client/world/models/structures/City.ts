import type { Mesh } from "../kit/Mesh";
import { EARLY } from "./city/Early";
import { LATE } from "./city/Late";

/** By age, from huts around a fire to towers of glass. */
const BUILD = [...EARLY, ...LATE];

export function city(m: Mesh, age: number, tier: number): void {
  BUILD[age](m, tier);
}
