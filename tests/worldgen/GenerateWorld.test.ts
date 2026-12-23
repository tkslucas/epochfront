import { TerrainType } from "@openfront/engine-api/game/GameTypes";
import type { MapFiles } from "@openfront/engine-api/game/MapFiles";
import { WORLD_KINDS, WORLD_SIZES } from "@openfront/engine-api/Schemas";
import { loadTerrainMap } from "@openfront/engine-lib/game/TerrainMapLoader";
import { deriveTerrain } from "@openfront/engine-lib/mapgen/DeriveTerrain";
import {
  downscaleTerrain,
  KIND,
  KIND_WATER,
  LAND_BIT,
  MAGNITUDE_MASK,
} from "@openfront/engine-lib/mapgen/TerrainBytes";
import { findBodies } from "@openfront/engine-lib/worldgen/Bodies";
import {
  generateWorld,
  placeFeatures,
  WORLD_TILES,
} from "@openfront/engine-lib/worldgen/index";
import { describe, expect, test, vi } from "vitest";
import { distance, fingerprint, world } from "./World";

// Making worlds is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const SEEDS = [1, 2, 3];

/** Shares of the land each landmass holds, largest first. */
function landmasses(terrain: Uint8Array, w: number, h: number): number[] {
  const bodies = findBodies(
    terrain.map((b) => b >> 7),
    w,
    h,
  );
  const sizes = Array.from(bodies.size).filter((_, b) => bodies.land[b] === 1);
  const land = sizes.reduce((a, b) => a + b, 0);
  return sizes.sort((a, b) => b - a).map((s) => s / land);
}

const filesPrint = (f: MapFiles): string =>
  fingerprint(f.mapBin!, f.map4xBin!, f.map16xBin!, JSON.stringify(f.manifest));

describe("generateWorld", () => {
  // A change in the first gives another world to every seed players shared, and
  // has to reach all clients of a room at once. The second is its features.
  test.each([
    ["continents", "ec97a062", "2e352a49"],
    ["pangaea", "d4064966", "aec3f8af"],
    ["archipelago", "80513722", "ec2ecbc3"],
    ["inland_sea", "9c3364d2", "5882aa32"],
    ["highlands", "945e0b73", "801b828e"],
  ] as const)("%s is the same everywhere", (kind, files, features) => {
    const { map, starts, files: made } = world(kind, 77);
    expect([
      filesPrint(made),
      fingerprint(JSON.stringify(placeFeatures(map, 77, starts))),
    ]).toEqual([files, features]);
  });

  test("the same config gives the same files", () => {
    const prints = [5, 5, 6].map((seed) =>
      filesPrint(generateWorld({ kind: "continents", seed, size: "duel" }, 6)),
    );
    expect(prints[1]).toBe(prints[0]);
    expect(prints[2]).not.toBe(prints[0]);
  });

  test("the terrain doesn't depend on how many start", () => {
    const { terrain } = world("pangaea", 1);
    expect(fingerprint(world("pangaea", 1, "duel", 3).terrain)).toBe(
      fingerprint(terrain),
    );
  });

  test("the largest seed works", () => {
    const { files } = world("inland_sea", 0xffff_ffff);
    expect(files.manifest.nations).toHaveLength(7);
  });

  test("sizes are multiples of 8, for the coarsest grid", () => {
    for (const size of WORLD_SIZES) {
      const [w, h] = WORLD_TILES[size];
      expect([w % 8, h % 8]).toEqual([0, 0]);
    }
  });

  test("the engine loads it", async () => {
    const files = generateWorld(
      { kind: "continents", seed: 1, size: "small" },
      4,
    );
    const { map, map4x } = files.manifest;
    const loaded = await loadTerrainMap(files);
    expect(loaded.gameMap.width()).toBe(1200);
    expect(loaded.gameMap.height()).toBe(800);
    expect(loaded.miniGameMap.width()).toBe(600);
    expect(loaded.gameMap.numLandTiles()).toBe(map.num_land_tiles);
    expect(loaded.miniGameMap.numLandTiles()).toBe(map4x.num_land_tiles);
    expect(loaded.nations).toHaveLength(4);
  });

  test.each(WORLD_KINDS)("%s has the bytes mapgen would derive", (kind) => {
    const { mapBin, map4xBin, map16xBin } = world(kind, 2).files;
    let source: { terrain: Uint8Array; width: number } | undefined;
    let [w, h] = WORLD_TILES.duel;
    let terrain: Uint8Array = mapBin!.slice();
    for (const bin of [mapBin!, map4xBin!, map16xBin!]) {
      deriveTerrain(terrain, w, h, { source });
      expect(fingerprint(bin)).toBe(fingerprint(terrain));
      source = { terrain, width: w };
      terrain = downscaleTerrain(terrain, w, h);
      w /= 2;
      h /= 2;
    }
  });
});

describe.each(WORLD_KINDS)("%s", (kind) => {
  test("land and relief are in proportion", () => {
    for (const seed of SEEDS) {
      const { map, terrain } = world(kind, seed);
      const share = map.numLandTiles() / terrain.length;
      const [least, most] = kind === "archipelago" ? [0.28, 0.36] : [0.4, 0.55];
      expect(share).toBeGreaterThanOrEqual(least);
      expect(share).toBeLessThanOrEqual(most);

      const count = new Map<TerrainType, number>();
      map.forEachTile((t) => {
        const type = map.terrainType(t);
        count.set(type, (count.get(type) ?? 0) + 1);
      });
      const of = (type: TerrainType) =>
        (count.get(type) ?? 0) / map.numLandTiles();
      expect(count.has(TerrainType.Impassable)).toBe(false);
      const rough = kind === "highlands";
      expect(of(TerrainType.Plains)).toBeGreaterThan(rough ? 0.45 : 0.6);
      expect(of(TerrainType.Plains)).toBeLessThan(rough ? 0.55 : 0.7);
      expect(of(TerrainType.Highland)).toBeGreaterThan(0.2);
      expect(of(TerrainType.Highland)).toBeLessThan(rough ? 0.4 : 0.28);
      expect(of(TerrainType.Mountain)).toBeGreaterThan(0.08);
      expect(of(TerrainType.Mountain)).toBeLessThan(rough ? 0.2 : 0.14);
    }
  });

  test("the sea runs all around it", () => {
    for (const seed of SEEDS) {
      const { map } = world(kind, seed);
      const w = map.width();
      const h = map.height();
      map.forEachTile((t) => {
        const x = map.x(t);
        const y = map.y(t);
        if (Math.min(x, y, w - 1 - x, h - 1 - y) >= 10) return;
        if (!map.isOcean(t)) throw new Error(`no ocean at ${x},${y}`);
      });
    }
  });

  test("the ground has no specks", () => {
    for (const seed of SEEDS) {
      const { map, terrain } = world(kind, seed);
      for (const least of [10, 20]) {
        const above = terrain.map((b) =>
          b >= LAND_BIT && (b & MAGNITUDE_MASK) >= least ? 1 : 0,
        );
        const { size } = findBodies(above, map.width(), map.height());
        expect(Math.min(...size)).toBeGreaterThanOrEqual(20);
      }
    }
  });

  test("the landmasses are of the kind asked for", () => {
    for (const seed of SEEDS) {
      const { map, terrain } = world(kind, seed);
      const shares = landmasses(terrain, map.width(), map.height());
      const large = shares.filter((s) => s > 0.08).length;
      switch (kind) {
        case "continents":
          expect(large).toBeGreaterThanOrEqual(2);
          expect(large).toBeLessThanOrEqual(5);
          expect(shares[0]).toBeLessThan(0.8);
          break;
        case "pangaea":
        case "highlands":
          expect(shares[0]).toBeGreaterThan(0.9);
          break;
        case "archipelago":
          expect(shares.length).toBeGreaterThanOrEqual(10);
          expect(shares[0]).toBeLessThan(0.45);
          break;
        case "inland_sea": {
          // Ocean in the middle, with land most of the way round it.
          const x = map.width() / 2;
          const y = map.height() / 2;
          let sea = 0;
          map.forEachTileInCircle(map.ref(x, y), 90, (t) => {
            if (map.isOcean(t)) sea++;
          });
          expect(sea).toBeGreaterThan(0.3 * Math.PI * 90 * 90);
          let shut = 0;
          for (let k = 0; k < 32; k++) {
            const dx = Math.cos((k * Math.PI) / 16);
            const dy = Math.sin((k * Math.PI) / 16);
            for (let d = 0; ; d++) {
              const u = Math.round(x + d * dx);
              const v = Math.round(y + d * dy);
              if (!map.isValidCoord(u, v)) break;
              if (!map.isLand(map.ref(u, v))) continue;
              shut++;
              break;
            }
          }
          expect(shut).toBeGreaterThan(22);
          break;
        }
      }
    }
  });

  test("starts are on open plains, apart, on land of some size", () => {
    for (const seed of SEEDS) {
      const { map, terrain, starts } = world(kind, seed);
      const w = map.width();
      const bodies = findBodies(
        terrain.map((b) => b >> 7),
        w,
        map.height(),
      );
      expect(starts).toHaveLength(7);
      const share = map.numLandTiles() / starts.length;
      let coastal = 0;
      starts.forEach((s, i) => {
        expect(map.terrainType(s)).toBe(TerrainType.Plains);
        for (const other of starts.slice(0, i)) {
          expect(distance(map, s, other)).toBeGreaterThan(
            0.35 * Math.sqrt(share),
          );
        }
        let land = 0;
        let sea = false;
        map.forEachTileInCircle(s, 90, (t, d2) => {
          if (d2 <= 400 && map.isLand(t)) land++;
          if (map.isOcean(t)) sea = true;
        });
        if (sea) coastal++;
        expect(land).toBeGreaterThan(0.6 * Math.PI * 400);
        const row = Math.floor(s / w);
        for (let r = bodies.rowStart[row]; r < bodies.rowStart[row + 1]; r++) {
          if (bodies.from[r] > s || bodies.to[r] <= s) continue;
          expect(bodies.size[bodies.body[r]]).toBeGreaterThan(0.3 * share);
        }
      });
      expect(coastal).toBeGreaterThan(starts.length / 2);
    }
  });
});

describe("start positions", () => {
  test("the first few are spread over the map too", () => {
    const { map, starts } = world("pangaea", 3, "duel", 12);
    const near = (some: readonly number[]) =>
      Math.min(
        ...some.flatMap((s, i) =>
          some.slice(0, i).map((o) => distance(map, s, o)),
        ),
      );
    expect(near(starts.slice(0, 4))).toBeGreaterThan(1.3 * near(starts));
  });

  test("there are as many as asked for, however many that is", () => {
    for (const spots of [0, 1, 2, 40, 150]) {
      const { starts, map } = world("archipelago", 1, "duel", spots);
      expect(starts).toHaveLength(spots);
      expect(new Set(starts).size).toBe(spots);
      for (const s of starts) expect(map.isLand(s)).toBe(true);
    }
  });
});

test("water bodies too small to matter are gone", () => {
  for (const kind of WORLD_KINDS) {
    const { terrain, map } = world(kind, 1);
    const bodies = findBodies(
      terrain.map((b) => (KIND[b] === KIND_WATER ? 0 : 1)),
      map.width(),
      map.height(),
    );
    bodies.size.forEach((size, b) => {
      expect(size).toBeGreaterThanOrEqual(bodies.land[b] === 1 ? 80 : 200);
    });
  }
});
