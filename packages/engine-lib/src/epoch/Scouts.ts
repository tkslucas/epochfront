import type { GameMap, TileRef } from "@openfront/engine-api/game/GameMap";

/** Only endless gold gets this many out: it keeps the game from slowing down. */
export const MAX_SCOUTS = 40;
/** How near a scout must come to a village. */
export const SCOUT_REACH = 14;
/** How far they see, which is enough to find a natural wonder. */
export const SCOUT_SIGHT = 68;

/** Tiles between two places a scout steps to. */
const STEP = 4;
/** Ticks for a step straight ahead, and for one across. */
const STRAIGHT = 7;
const ACROSS = 10;
const WAYS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
] as const;

/** Free the first time; then dearer with every age, for a spy, and for each out. */
export const scoutPrice = (
  sent: number,
  age: number,
  spy: boolean,
  out: number,
): number =>
  sent === 0
    ? 0
    : ((spy ? 30_000 : 20_000) + 10_000 * age) * (1 + EACH_OUT * out);
/** What each one already out adds to the price of the next. */
const EACH_OUT = 0.5;

/** How far a civilization sees from its border. */
export const HOME_SIGHT = 30;

/** Ticks a scout lasts away from friendly land, without finding anything. */
export const scoutSupplies = (age: number): number => 200 + 20 * age;

export const suppliesLeft = (
  s: { left: number; away: number | null },
  now: number,
): number => (s.away === null ? s.left : Math.max(0, s.left - (now - s.away)));

const middle = (map: GameMap, x: number, y: number): TileRef | null => {
  const tx = x * STEP + STEP / 2;
  const ty = y * STEP + STEP / 2;
  return map.isValidCoord(tx, ty) ? map.ref(tx, ty) : null;
};

/**
 * The shortest walk to a tile, or toward it: as near as the time allows and
 * the land goes. Water is only crossed by those who can sail.
 */
export function scoutPath(
  map: GameMap,
  from: TileRef,
  to: TileRef,
  ticks: number,
  sails: boolean,
): TileRef[] {
  const columns = Math.ceil(map.width() / STEP);
  const rows = Math.ceil(map.height() / STEP);
  const cell = (t: TileRef) =>
    Math.floor(map.y(t) / STEP) * columns + Math.floor(map.x(t) / STEP);
  const goal = cell(to);
  const [gx, gy] = [goal % columns, Math.floor(goal / columns)];
  const start = cell(from);
  const came = new Int32Array(columns * rows);
  const cost = new Int32Array(columns * rows).fill(0x7fffffff);
  cost[start] = 0;
  // One bucket a tick: whole costs need no heap.
  const buckets: (number[] | undefined)[] = [[start]];
  let best = start;
  let least = Infinity;
  search: for (let now = 0; now < buckets.length; now++) {
    const bucket = buckets[now];
    if (bucket === undefined) continue;
    for (let i = 0; i < bucket.length; i++) {
      const at = bucket[i];
      if (cost[at] !== now) continue;
      const x = at % columns;
      const y = Math.floor(at / columns);
      const left = (x - gx) * (x - gx) + (y - gy) * (y - gy);
      if (left < least) {
        least = left;
        best = at;
        if (at === goal) break search;
      }
      for (let w = 0; w < WAYS.length; w++) {
        const nx = x + WAYS[w][0];
        const ny = y + WAYS[w][1];
        if (nx < 0 || ny < 0 || nx >= columns || ny >= rows) continue;
        const tile = middle(map, nx, ny);
        if (tile === null || map.isImpassable(tile)) continue;
        if (!sails && !map.isLand(tile)) continue;
        const next = ny * columns + nx;
        const then = now + (w < 4 ? STRAIGHT : ACROSS);
        if (then > ticks || then >= cost[next]) continue;
        cost[next] = then;
        came[next] = at;
        (buckets[then] ??= []).push(next);
      }
    }
  }
  const path: TileRef[] = [];
  for (let at = best; at !== start; at = came[at]) {
    path.push(middle(map, at % columns, Math.floor(at / columns))!);
  }
  path.push(from);
  return path.reverse();
}

/** Ticks between two neighbors on a scout's path. */
function stepTicks(width: number, a: TileRef, b: TileRef): number {
  const straight =
    a % width === b % width || Math.floor(a / width) === Math.floor(b / width);
  return straight ? STRAIGHT : ACROSS;
}

export function pathTicks(width: number, path: readonly TileRef[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    total += stepTicks(width, path[i - 1], path[i]);
  }
  return total;
}

/** The last place it passed, and how far it is toward the next, 0 to 1. */
export function scoutAt(
  width: number,
  path: readonly TileRef[],
  elapsed: number,
): { index: number; toward: number } {
  let left = Math.max(0, elapsed);
  for (let i = 1; i < path.length; i++) {
    const step = stepTicks(width, path[i - 1], path[i]);
    if (left < step) return { index: i - 1, toward: left / step };
    left -= step;
  }
  return { index: path.length - 1, toward: 0 };
}
