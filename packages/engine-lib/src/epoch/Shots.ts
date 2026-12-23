import type { WeaponDef } from "@openfront/engine-api/epoch/Structures";
import type { GameMap, TileRef } from "@openfront/engine-api/game/GameMap";

/** The ground a shot or a fire covers: everything within `radius` of a line. */
export interface Strip {
  a: TileRef;
  b: TileRef;
  radius: number;
}

/**
 * The two ends of what lands, for a shot from one place at another. Planes drop
 * along the way they fly, and never on where they took off.
 */
export function lineOf(
  { radius, line }: WeaponDef,
  from: { x: number; y: number },
  to: { x: number; y: number },
): { ax: number; ay: number; bx: number; by: number } {
  const { x, y } = to;
  if (line === 0) return { ax: x, ay: y, bx: x, by: y };
  let dx = x - from.x;
  let dy = y - from.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length === 0) [dx, dy] = [1, 0];
  else [dx, dy] = [dx / length, dy / length];
  const short = Math.max(0, Math.min(line / 2, length - radius * 2));
  const beyond = line - short;
  return {
    ax: x - dx * short,
    ay: y - dy * short,
    bx: x + dx * beyond,
    by: y + dy * beyond,
  };
}

/** Where a shot from `src` at `dst` lands. */
export function stripOf(
  map: GameMap,
  weapon: WeaponDef,
  src: TileRef,
  dst: TileRef,
): Strip {
  const at = (t: TileRef) => ({ x: map.x(t), y: map.y(t) });
  const { ax, ay, bx, by } = lineOf(weapon, at(src), at(dst));
  const end = (x: number, y: number): TileRef =>
    map.ref(
      Math.min(map.width() - 1, Math.max(0, Math.round(x))),
      Math.min(map.height() - 1, Math.max(0, Math.round(y))),
    );
  return { a: end(ax, ay), b: end(bx, by), radius: weapon.radius };
}

/** Whether a tile lies in it. */
export function inStrip(map: GameMap, s: Strip, tile: TileRef): boolean {
  const ax = map.x(s.a);
  const ay = map.y(s.a);
  const dx = map.x(s.b) - ax;
  const dy = map.y(s.b) - ay;
  const px = map.x(tile) - ax;
  const py = map.y(tile) - ay;
  const length = dx * dx + dy * dy;
  const t =
    length === 0 ? 0 : Math.min(1, Math.max(0, (px * dx + py * dy) / length));
  const ox = px - dx * t;
  const oy = py - dy * t;
  return ox * ox + oy * oy <= s.radius * s.radius;
}

/** Tiles in it by owner, by smallID; land nobody holds is left out. */
export function strippedTiles(map: GameMap, s: Strip): Map<number, number> {
  const counts = new Map<number, number>();
  const { a, b, radius } = s;
  const r = Math.ceil(radius);
  const x0 = Math.max(0, Math.min(map.x(a), map.x(b)) - r);
  const x1 = Math.min(map.width() - 1, Math.max(map.x(a), map.x(b)) + r);
  const y0 = Math.max(0, Math.min(map.y(a), map.y(b)) - r);
  const y1 = Math.min(map.height() - 1, Math.max(map.y(a), map.y(b)) + r);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const tile = map.ref(x, y);
      const owner = map.ownerID(tile);
      if (owner === 0 || !inStrip(map, s, tile)) continue;
      counts.set(owner, (counts.get(owner) ?? 0) + 1);
    }
  }
  return counts;
}

/** This much of a friend's land in a shot ends the friendship. */
export const FRIENDLY_FIRE = 60;
