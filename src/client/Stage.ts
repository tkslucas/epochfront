import type { Config } from "@openfront/engine-lib/configuration/Config";
import type { TerrainMapData } from "@openfront/engine-lib/game/TerrainMapLoader";
import type { EventBus } from "@openfront/shared/EventBus";
import type { MapView } from "./Painter";
import {
  createRenderSettings,
  drawsInSoftware,
  MapRenderer,
  preloadAtlasData,
  renderDpr,
} from "./render/gl";
import { ALL_UNIT_TYPES } from "./render/types";
import type { TransformHandler } from "./TransformHandler";
import { USER_SETTINGS_CHANGED_EVENT, type UserSettings } from "./UserSettings";
import { createCanvas } from "./Utils";
import type { GameView } from "./view";
import { Exploration } from "./world/fog/Exploration";
import { Veil } from "./world/fog/Veil";
import { Actors } from "./world/actors";
import { loadFaces, WorldRenderer } from "./world/WorldRenderer";
import { WorldTransform } from "./world/WorldTransform";

/** The map on screen: a renderer, its camera, and the loop that draws it. */
export interface Stage {
  view: MapView;
  transform: TransformHandler;
  /** How well a tile is known, 0 to 1; half is the edge of the fog. */
  seen(x: number, y: number): number;
  start(): void;
  dispose(): void;
}

/** One of the two ways to draw the map, on a canvas of its own. */
interface Drawing {
  view: MapView;
  draw(dt: number, now: number): void;
  dispose(): void;
}

/** Calls that set a state; the next renderer gets the last of each. */
const STICKY = new Set<PropertyKey>([
  "setAltView",
  "setGridView",
  "setHighlightStructureTypes",
  "setSelectedUnits",
  "updateGhostPreview",
]);

export async function createStage(
  terrain: TerrainMapData,
  config: Config,
  game: GameView,
  bus: EventBus,
  overlay: HTMLElement,
  settings: UserSettings,
): Promise<Stage> {
  const transform = new WorldTransform(game, bus, overlay, settings);
  const exploration = new Exploration(
    game.width(),
    game.height(),
    config.gameConfig().epoch?.fog !== false,
  );
  const strategic = async (): Promise<Drawing> => {
    await preloadAtlasData();
    transform.canTilt = false;
    transform.heightAt = () => 0;
    return strategicDrawing(terrain, config, game, transform, exploration);
  };
  const world = async (): Promise<Drawing> => {
    await loadFaces();
    transform.canTilt = true;
    const canvas = mapCanvas();
    try {
      const view = new WorldRenderer(canvas, config, game, transform, exploration, settings, (c) => new Actors(c));
      return {
        view,
        draw: (dt, now) => view.draw(dt, now),
        dispose: () => {
          view.dispose();
          canvas.remove();
        },
      };
    } catch (e) {
      canvas.remove();
      throw e;
    }
  };
  const build = async (): Promise<Drawing> => {
    // The 3D world needs a graphics card.
    if (settings.view() === "strategic" || drawsInSoftware()) return strategic();
    try {
      return await world();
    } catch (e) {
      console.warn("[Stage] no 3D world here, drawing the strategic view", e);
      return strategic();
    }
  };

  let current = await build();
  let repaint: (() => void) | null = null;
  const sticky = new Map<PropertyKey, unknown[]>();
  const view = new Proxy({} as MapView, {
    get(_, key) {
      if (key === "updateEpoch") {
        return (...args: Parameters<NonNullable<MapView["updateEpoch"]>>) => {
          exploration.update(game);
          current.view.updateEpoch?.(...args);
        };
      }
      const target = current.view as unknown as Record<PropertyKey, unknown>;
      const value = target[key];
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        if (STICKY.has(key)) sticky.set(key, args);
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
    set(_, key, value) {
      if (key === "onContextRestored") repaint = value as () => void;
      (current.view as unknown as Record<PropertyKey, unknown>)[key] = value;
      return true;
    },
  });

  let raf = 0;
  let before = 0;
  let disposed = false;
  const draw = (now: number) => {
    raf = requestAnimationFrame(draw);
    const dt = before === 0 ? 1 / 60 : Math.min(0.1, (now - before) / 1000);
    before = now;
    transform.update(dt);
    current.draw(dt, now);
  };
  let turn = Promise.resolve();
  const change = () => {
    turn = turn.then(async () => {
      if (disposed) return;
      const next = await build();
      if (disposed) return next.dispose();
      const old = current;
      current = next;
      next.view.onContextRestored = repaint;
      repaint?.();
      for (const [key, args] of sticky) {
        (next.view as unknown as Record<PropertyKey, (...a: unknown[]) => void>)[key](...args);
      }
      old.dispose();
    });
  };
  const event = `${USER_SETTINGS_CHANGED_EVENT}:view`;
  globalThis.addEventListener(event, change);

  return {
    view,
    transform,
    seen: (x, y) => exploration.at(x, y),
    start: () => {
      raf = requestAnimationFrame(draw);
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(raf);
      globalThis.removeEventListener(event, change);
      current.dispose();
      transform.dispose();
    },
  };
}

function mapCanvas(): HTMLCanvasElement {
  const canvas = createCanvas();
  canvas.style.pointerEvents = "none";
  document.body.insertBefore(canvas, document.body.firstChild);
  return canvas;
}

/** OpenFront's own 2D renderer. */
function strategicDrawing(
  terrain: TerrainMapData,
  config: Config,
  game: GameView,
  transform: TransformHandler,
  exploration: Exploration,
): Drawing {
  const map = terrain.gameMap;
  const width = map.width();
  const height = map.height();
  const settings = createRenderSettings();
  // The table the 3D world lies on.
  settings.terrain.backgroundColor = "#15110e";
  const canvas = mapCanvas();
  const veil = new Veil(mapCanvas(), exploration, width, height, (tile) => map.isLand(tile));
  canvas.after(veil.canvas);

  // The renderer asks for frames; the stage's loop grants them once the
  // camera is in place, so the two never drift apart.
  let frame: FrameRequestCallback | null = null;
  const view = new MapRenderer(
    canvas,
    {
      mapWidth: width,
      mapHeight: height,
      unitTypes: [...ALL_UNIT_TYPES],
      players: [],
      maxPlayers: 512,
    },
    () => {
      const bytes = new Uint8Array(width * height);
      for (let i = 0; i < bytes.length; i++) bytes[i] = map.terrainByte(i);
      return bytes;
    },
    new Float32Array(4096 * 2 * 4),
    config,
    settings,
    (cb) => {
      frame = cb;
      return 0;
    },
    () => {
      frame = null;
    },
  );
  return {
    view,
    draw: (dt, now) => {
      exploration.frame(dt);
      veil.frame(transform);
      const { scale, offsetX, offsetY } = transform;
      const { width: w, height: h } = transform.boundingRect();
      view.setCameraState(
        offsetX + width / 2 + (w - width) / (2 * scale),
        offsetY + height / 2 + (h - height) / (2 * scale),
        scale * renderDpr(),
      );
      const next = frame;
      frame = null;
      next?.(now);
    },
    dispose: () => {
      view.dispose();
      veil.dispose();
      canvas.remove();
    },
  };
}
