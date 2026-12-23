import type { WorldConfig } from "@openfront/engine-api/Schemas";
import { generateWorld } from "@openfront/engine-lib/worldgen/index";
import { mapFilesTransfer } from "@openfront/shared/GameMapLoader";

self.onmessage = (e: MessageEvent<{ world: WorldConfig; spots: number }>) => {
  const files = generateWorld(e.data.world, e.data.spots);
  self.postMessage(files, { transfer: mapFilesTransfer(files) });
};
