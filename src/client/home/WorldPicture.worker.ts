import type { WorldConfig } from "@openfront/engine-api/Schemas";
import { thumbnailPixels } from "@openfront/engine-lib/mapgen/Thumbnail";
import { generateWorld } from "@openfront/engine-lib/worldgen/index";
import { type Ground, landFor } from "../panels/tree/unknownLand";
import { drawSheet, type Land, type Paper, type Sheet } from "./chart/sheet";

export interface Order {
  /** The map, or what to make it from. */
  of: Land | WorldConfig | Ground;
  paper: Paper;
}
export interface Drawn {
  land: Land;
  sheet: Sheet;
}

self.onmessage = ({ data: { of, paper } }: MessageEvent<Order>) => {
  const land = "rgba" in of ? of : "places" in of ? landFor(of) : fromAbove(of);
  const drawn: Drawn = { land, sheet: drawSheet(land, paper) };
  self.postMessage(drawn, {
    transfer: [land.rgba.buffer, drawn.sheet.pixels.buffer],
  });
};

function fromAbove(world: WorldConfig): Land {
  const { mapBin, manifest } = generateWorld(world, 1);
  const { width, height } = manifest.map;
  return thumbnailPixels(mapBin as Uint8Array, width, height);
}
