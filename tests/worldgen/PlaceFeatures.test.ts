import { LANDMARKS } from "@openfront/engine-api/epoch/Landmarks";
import { RESOURCES } from "@openfront/engine-api/epoch/Resources";
import type { GameMap, TileRef } from "@openfront/engine-api/game/GameMap";
import type { MapManifest } from "@openfront/engine-api/game/MapFiles";
import { WORLD_KINDS } from "@openfront/engine-api/Schemas";
import { genTerrainFromBin } from "@openfront/engine-lib/game/TerrainMapLoader";
import {
  type PlacedFeature,
  placeFeatures,
} from "@openfront/engine-lib/worldgen/index";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { describe, expect, test, vi } from "vitest";
import { distance, world } from "./World";

// Making worlds is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

async function realMap(
  dir: string,
): Promise<{ map: GameMap; starts: TileRef[] }> {
  const at = path.join(ROOT, dir);
  const manifest = JSON.parse(
    fs.readFileSync(path.join(at, "manifest.json"), "utf8"),
  ) as MapManifest;
  const bin = new Uint8Array(fs.readFileSync(path.join(at, "map.bin")));
  const map = await genTerrainFromBin(manifest.map, bin);
  const starts = (manifest.nations ?? [])
    .filter((n) => n.coordinates !== undefined)
    .map((n) => map.ref(n.coordinates![0], n.coordinates![1]));
  return { map, starts };
}

const of = (features: readonly PlacedFeature[], kind: PlacedFeature["kind"]) =>
  features.filter((f) => f.kind === kind);

/** What holds on any map, real or generated. */
function checkPlaces(
  map: GameMap,
  starts: readonly TileRef[],
  features: readonly PlacedFeature[],
): void {
  features.forEach((f, i) => {
    expect(map.isLand(f.tile) && !map.isImpassable(f.tile)).toBe(true);
    expect(f.name).not.toBe("");
    for (const s of starts) {
      expect(distance(map, f.tile, s)).toBeGreaterThanOrEqual(15);
    }
    for (const other of features.slice(0, i)) {
      expect(distance(map, f.tile, other.tile)).toBeGreaterThanOrEqual(14);
    }

    const defs: readonly { id: string; ground: readonly string[] }[] =
      f.kind === "resource" ? RESOURCES : LANDMARKS;
    const ground =
      f.kind === "village"
        ? ["plains", "hills"]
        : defs.find((d) => d.id === f.what)!.ground;
    const height = map.magnitude(f.tile);
    const here = map.isShore(f.tile)
      ? "shore"
      : height < 10
        ? "plains"
        : height < 20
          ? "hills"
          : "mountain";
    expect(ground).toContain(here);
    if (here !== "shore") {
      map.forEachTileInCircle(f.tile, 3, (t) => {
        expect(map.isLand(t)).toBe(true);
      });
    }
  });
  const names = of(features, "village").map((f) => f.name);
  expect(new Set(names).size).toBe(names.length);
  const wonders = of(features, "landmark").map((f) => f.what);
  expect(new Set(wonders).size).toBe(wonders.length);
}

describe.each(WORLD_KINDS)("features of %s", (kind) => {
  const { map, starts } = world(kind, 1);
  const features = placeFeatures(map, 1, starts);
  const land = map.numLandTiles();

  test("are the same every time", () => {
    expect(placeFeatures(map, 1, starts)).toEqual(features);
    expect(placeFeatures(map, 2, starts)).not.toEqual(features);
  });

  test("lie where they may", () => checkPlaces(map, starts, features));

  test("are as many as the land carries", () => {
    const villages = Math.max(10, land / 9000);
    expect(of(features, "village").length).toBeGreaterThan(0.9 * villages);
    expect(of(features, "village").length).toBeLessThan(1.1 * villages + 1);
    // A small map has more: three of each strategic one, one for each start.
    const resources = Math.max(18, land / 6500);
    expect(of(features, "resource").length).toBeGreaterThan(0.9 * resources);
    expect(of(features, "resource").length).toBeLessThan(
      1.1 * resources + starts.length,
    );
    expect(of(features, "landmark").length).toBeGreaterThanOrEqual(3);
  });

  test("leave no strategic resource out", () => {
    for (const { id, kind } of RESOURCES) {
      if (kind !== "strategic") continue;
      const deposits = features.filter((f) => f.what === id);
      expect(deposits.length, id).toBeGreaterThanOrEqual(3);
    }
  });

  test("give each start a village and a resource", () => {
    for (const s of starts) {
      for (const kind of ["village", "resource"] as const) {
        const near = of(features, kind).some(
          (f) => distance(map, f.tile, s) <= 60,
        );
        expect(near, kind).toBe(true);
      }
    }
  });
});

test("luxuries lie in regions of their own", () => {
  const { map, starts } = world("pangaea", 1, "small", 11);
  const luxury = new Set<string>(
    RESOURCES.filter((r) => r.kind === "luxury").map((r) => r.id),
  );
  const deposits = placeFeatures(map, 1, starts).filter((f) =>
    luxury.has(f.what),
  );
  expect(new Set(deposits.map((f) => f.what)).size).toBeGreaterThanOrEqual(5);
  // The nearest other deposit is mostly of the same luxury.
  const alike = deposits.filter((f) => {
    const [nearest] = deposits
      .filter((o) => o !== f)
      .sort(
        (a, b) => distance(map, a.tile, f.tile) - distance(map, b.tile, f.tile),
      );
    return nearest.what === f.what;
  });
  expect(alike.length).toBeGreaterThan(deposits.length / 2);
});

describe("features of real maps", () => {
  test.each(["tests/testdata/maps/world", "resources/maps/world"])(
    "%s",
    async (dir) => {
      const { map, starts } = await realMap(dir);
      const features = placeFeatures(map, 9, starts);
      checkPlaces(map, starts, features);
      expect(of(features, "village").length).toBeGreaterThan(40);
      expect(of(features, "resource").length).toBeGreaterThan(70);
      expect(of(features, "landmark").length).toBeGreaterThanOrEqual(5);
    },
  );

  test("tiny ones get what fits", async () => {
    for (const name of ["half_land_half_ocean", "ocean_and_land", "plains"]) {
      const { map } = await realMap(`tests/testdata/maps/${name}`);
      checkPlaces(map, [], placeFeatures(map, 1, []));
    }
  });
});
