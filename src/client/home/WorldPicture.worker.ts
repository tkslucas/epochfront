import type { WorldConfig } from "@openfront/engine-api/Schemas";
import { thumbnailPixels } from "@openfront/engine-lib/mapgen/Thumbnail";
import { generateWorld } from "@openfront/engine-lib/worldgen/index";

self.onmessage = (e: MessageEvent<WorldConfig>) => {
  const { mapBin, manifest } = generateWorld(e.data, 1);
  const { width, height } = manifest.map;
  const picture = thumbnailPixels(mapBin as Uint8Array, width, height);
  self.postMessage(picture, { transfer: [picture.rgba.buffer] });
};
