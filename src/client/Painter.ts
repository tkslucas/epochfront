import { PlayerType } from "@openfront/engine-api/game/GameTypes";
import { buildTerrainRowSpans } from "./render/frame/derive/TerrainRowSpans";
import { uploadFrameData } from "./render/frame/Upload";
import type { MapRenderer, PlayerStatic, SpawnCenter } from "./render/gl";
import { PALETTE_SIZE, writePaletteEntry } from "./render/gl/utils/PlayerPalette";
import type { UnitState } from "./render/types";
import type { GameView, PlayerView } from "./view";
import type { EpochView } from "./view/EpochView";

/** What a map renderer has to offer: OpenFront's 2D one, or the 3D world. */
export type MapView = { [K in keyof MapRenderer]: MapRenderer[K] } & {
  /** Ages, features and moments, after each tick. */
  updateEpoch?(epoch: EpochView, game: GameView): void;
};

/** Hands each tick's state to the renderer. */
export class Painter {
  private readonly palette = new Float32Array(PALETTE_SIZE * 2 * 4);
  private readonly patternMeta = new Float32Array(PALETTE_SIZE * 4);
  private readonly patternData = new Uint8Array(PALETTE_SIZE * 1024);
  private readonly known = new Map<number, string>();
  private readonly spawns = new Map<number, number>();
  private me = 0;

  constructor(private readonly view: MapView) {}

  update(game: GameView): void {
    this.syncPlayers(game);
    this.syncMe(game);
    this.syncSpawns(game);
    this.syncTerrain(game);
    uploadFrameData(this.view, game.frameData());
    this.view.updateEpoch?.(game.epoch, game);
  }

  /** Sends everything again: a new renderer, or a restored GL context. */
  repaint(game: GameView): void {
    this.known.clear();
    this.spawns.clear();
    this.me = 0;
    const { view } = this;
    const width = game.width();
    const height = game.height();
    const terrain = new Uint8Array(width * height);
    for (let i = 0; i < terrain.length; i++) terrain[i] = game.terrainByte(i);
    view.applyTerrainRects([{ x: 0, y: 0, w: width, h: height }], terrain);
    const frame = game.frameData();
    view.uploadTileAndTrailState(frame.tileState, frame.trailState);
    view.updateStructures(frame.units as Map<number, UnitState>);
    view.uploadRailroadState(frame.railroadState);
    view.updateRelations(frame.relationMatrix, frame.relationSize);
    this.update(game);
  }

  private syncPlayers(game: GameView): void {
    const fresh: PlayerStatic[] = [];
    let renamed = false;
    for (const p of game.players()) {
      const id = p.smallID();
      const name = p.displayName();
      const before = this.known.get(id);
      if (before === name) continue;
      this.known.set(id, name);
      if (before === undefined) fresh.push(this.describe(p));
      else renamed = true;
    }
    if (fresh.length > 0) {
      this.view.addPlayers(
        fresh,
        this.palette,
        this.patternMeta,
        this.patternData,
      );
    }
    if (renamed) {
      this.view.refreshNames(
        new Map(
          game
            .players()
            .map((p) => [p.id(), { displayName: p.displayName(), staff: 0 }]),
        ),
      );
    }
  }

  private describe(p: PlayerView): PlayerStatic {
    writePaletteEntry(
      this.palette,
      p.smallID(),
      p.territoryColor(),
      p.borderColor(),
    );
    return { ...p.static, color: p.territoryColor().toHex() };
  }

  private syncMe(game: GameView): void {
    const me = game.myPlayer();
    const id = me?.smallID() ?? 0;
    if (id === this.me) return;
    this.me = id;
    this.view.setLocalPlayerID(id);
    if (me !== null) {
      const { r, g, b } = me.railColor().toRgb();
      this.view.setLocalRailColor(r / 255, g / 255, b / 255);
    }
  }

  private syncSpawns(game: GameView): void {
    const centers: SpawnCenter[] = [];
    const me = game.myPlayer();
    for (const p of game.players()) {
      const tile = p.state.spawnTile;
      if (tile === undefined) continue;
      const x = game.x(tile);
      const y = game.y(tile);
      if (this.spawns.get(p.smallID()) !== tile) {
        this.spawns.set(p.smallID(), tile);
        this.view.setPlayerSpawn(p.smallID(), x, y);
      }
      if (!game.inSpawnPhase() || p.type() !== PlayerType.Human) continue;
      const isSelf = p === me;
      const { r, g, b } = p.territoryColor().toRgb();
      centers.push({
        x,
        y,
        r: isSelf ? 1 : r / 255,
        g: isSelf ? 0.84 : g / 255,
        b: isSelf ? 0.3 : b / 255,
        isSelf,
        isTeammate: false,
      });
    }
    this.view.updateSpawnOverlay(game.inSpawnPhase(), centers);
  }

  private syncTerrain(game: GameView): void {
    const refs = game.recentlyUpdatedTerrainTiles();
    if (refs.length === 0) return;
    const { rects, bytes } = buildTerrainRowSpans(refs, game.width(), (ref) =>
      game.terrainByte(ref),
    );
    this.view.applyTerrainRects(rects, bytes);
  }
}
