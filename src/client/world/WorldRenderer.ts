import "@fontsource/im-fell-english/400.css";
import "@fontsource/im-fell-english/400-italic.css";
import { stageOf } from "@openfront/engine-api/epoch/Structures";
import { PlayerType, UnitType } from "@openfront/engine-api/game/GameTypes";
import type { Config } from "@openfront/engine-lib/configuration/Config";
import {
  Color,
  DataTexture,
  LinearFilter,
  Matrix4,
  RGFormat,
  type ShaderMaterial,
  Scene,
  SRGBColorSpace,
  Texture,
  UnsignedByteType,
  Vector2,
  Vector4,
  WebGLRenderer,
} from "three";
import type { MapView } from "../Painter";
import type { SpawnCenter } from "../render/gl";
import type { RenderSettings } from "../render/gl";
import type { AttackTroopLabel } from "../render/gl/passes/WorldTextPass";
import {
  STRUCTURE_TYPES,
  type AttackRingInput,
  type BonusEvent,
  type ConquestFx,
  type DeadUnitFx,
  type GhostPreviewData,
  type NameEntry,
  type NukeTelegraphData,
  type NukeTrajectoryData,
  type PlayerNameStatic,
  type PlayerState,
  type PlayerStatic,
  type PlayerStatusData,
  type TerrainRect,
  type UnitState,
} from "../render/types";
import type { UserSettings } from "../UserSettings";
import { isDark } from "../utilities/DarkMode";
import { prefersReducedMotion } from "../utilities/ReducedMotion";
import type { GameView } from "../view";
import type { EpochView } from "../view/EpochView";
import type { ActorsView, BedModel, WorldContext } from "./context";
import { type Exploration, FOG_CELL } from "./fog/Exploration";
import { type FlagAt, Flags } from "./fog/Flags";
import { chartFrame } from "./fog/Frame";
import { Ornaments } from "./fog/Ornaments";
import { grade } from "./Grade";
import { Glyphs, ROMAN } from "./labels/Glyphs";
import { Lettering } from "./labels/Lettering";
import { Names } from "./labels/Names";
import { padOf } from "./models";
import { footprintOf } from "./models/kit/Footprint";
import { Quality } from "./Quality";
import { Daylight } from "./sky/Daylight";
import { type Lamp, Lamps } from "./sky/Lamps";
import { Climate } from "./terrain/Climate";
import { Field, type Rect } from "./terrain/Field";
import { Forest } from "./terrain/Forest";
import { Ground } from "./terrain/Ground";
import { detailTexture, noiseTexture, tileHash } from "./terrain/Noise";
import { Relight } from "./terrain/Relight";
import { Soil } from "./terrain/Soil";
import { MAX_PLAYERS, STAMPS, Territory } from "./territory/Territory";
import type { WorldTransform } from "./WorldTransform";

const OWNER = 0xfff;
/** How brightly what is built lights the ground at night. */
const LAMPS: Partial<Record<string, number>> = {
  [UnitType.City]: 0.9,
  [UnitType.Wonder]: 1,
  [UnitType.Port]: 0.8,
  [UnitType.Factory]: 0.8,
  [UnitType.Spaceport]: 1,
};
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The map's letters are drawn once into an atlas, so fonts come first. */
export async function loadFaces(): Promise<void> {
  await Promise.all([
    document.fonts.load('56px "IM Fell English"', "Aa"),
    document.fonts.load('italic 56px "IM Fell English"', "Aa"),
  ]).catch(() => {});
}

export type MakeActors = (context: WorldContext) => ActorsView;

/** The living map: ground, sea, borders, paper and names, in three.js. */
export class WorldRenderer implements MapView, WorldContext {
  onContextRestored: (() => void) | null = null;
  onContextEvent: MapView["onContextEvent"] = null;
  readonly glLimited: MapView["glLimited"] = null;
  readonly gpu: MapView["gpu"] = null;
  contextLossCount = 0;

  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera;
  readonly width: number;
  readonly height: number;
  readonly daylight = new Daylight();
  readonly sun = this.daylight.uniforms.uSun.value;
  readonly quality: Quality;
  readonly uniforms;

  private readonly field: Field;
  private readonly climate: Climate;
  private readonly soil: Soil;
  private readonly relight: Relight;
  private readonly lamps: Lamps;
  private readonly territory: Territory;
  private readonly ground: Ground;
  private readonly fogTexture: DataTexture;
  private readonly forest: Forest;
  private readonly ornaments: Ornaments;
  private readonly flags: Flags;
  private readonly lettering: Lettering;
  private readonly names: Names;
  private readonly actors: ActorsView;
  private readonly ages = new Uint8Array(MAX_PLAYERS);
  private readonly turns: (readonly string[])[] = [];
  private readonly colors: { fill: Color; border: Color }[] = [];
  private readonly highlight = new Float32Array(MAX_PLAYERS);
  private readonly stopListening: () => void;
  private tileState: Uint16Array;
  private me = 0;
  private hovered = 0;
  private alt = 0;
  private altGoal = 0;
  private grid = 0;
  private gridGoal = 0;
  /** 1 under a dark interface, for the paper; null before the first frame. */
  private dark: number | null = null;
  private fogVersion = 0;
  private groundVersion = 0;
  private time = 0;
  private lost = false;
  private shaking = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly config: Config,
    readonly game: GameView,
    private readonly transform: WorldTransform,
    readonly exploration: Exploration,
    settings: UserSettings,
    makeActors: MakeActors,
  ) {
    this.camera = transform.camera;
    this.width = game.width();
    this.height = game.height();
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (
      this.renderer.capabilities.maxTextureSize <
      Math.max(this.width, this.height)
    ) {
      this.renderer.dispose();
      throw new Error("This device can't hold the map in one texture");
    }
    // Asking for errors makes the page wait for every shader.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    grade(this.renderer);
    this.renderer.setClearColor(0x15110e);
    this.renderer.info.autoReset = false;
    this.quality = new Quality(this.renderer, () => settings.quality());

    const terrain = new Uint8Array(this.width * this.height);
    for (let i = 0; i < terrain.length; i++) terrain[i] = game.terrainByte(i);
    this.field = new Field(this.width, this.height, terrain);
    let seed = this.width * 31 + this.height;
    for (let i = 0; i < terrain.length; i += 977)
      seed = (seed * 33 + terrain[i]) | 0;
    this.climate = new Climate(this.width, this.height, seed);
    this.soil = new Soil(this.field, this.climate);
    this.territory = new Territory(this.renderer, this.field);
    this.tileState = game.tileStateBuffer();
    this.territory.load(this.tileState);

    this.fogTexture = new DataTexture(
      exploration.data as Uint8Array<ArrayBuffer>,
      exploration.cols,
      exploration.rows,
      RGFormat,
      UnsignedByteType,
    );
    this.fogTexture.magFilter = this.fogTexture.minFilter = LinearFilter;
    this.fogTexture.unpackAlignment = 1;
    this.fogTexture.needsUpdate = true;
    this.relight = new Relight(
      this.renderer,
      this.field.texture,
      this.width,
      this.height,
    );
    this.lamps = new Lamps(this.renderer, this.width, this.height, (x, z) =>
      this.seenAt(x, z),
    );
    const { uniforms: sky } = this.daylight;
    sky.uHorizon.value = this.relight.horizon;
    sky.uGlow.value = this.lamps.texture;

    this.uniforms = {
      ...sky,
      uTime: { value: 0 },
      uDark: { value: 0 },
      uFogMap: { value: this.fogTexture as Texture },
      uMapSize: { value: new Vector2(this.width, this.height) },
      uHeightMap: { value: this.field.texture as Texture },
      uClimate: { value: this.climate.texture as Texture },
      uClimateScale: { value: new Vector2(...this.climate.scale) },
      uShadowMap: { value: null as Texture | null },
      uShadowMatrix: { value: new Matrix4() },
      uShadowOn: { value: 0 },
      uFogSize: {
        value: new Vector2(
          exploration.cols * FOG_CELL,
          exploration.rows * FOG_CELL,
        ),
      },
      uField: { value: this.field.texture as Texture },
      uNoise: { value: noiseTexture() as Texture },
      uTilePixels: { value: 1 },
      uScreen: { value: new Vector2(1, 1) },
      uTilt: { value: 0 },
      uReach: { value: 1000 },
      uComplete: { value: exploration.complete },
      uCompass: { value: new Vector4(0, 0, 0, 0) },
      uHub: { value: new Vector2(0, 0) },
    };
    const groundUniforms = {
      ...this.uniforms,
      uLight: { value: this.relight.texture },
      uDetail: { value: detailTexture() },
      uSoil: { value: this.soil.texture },
      uBorders: { value: this.territory.borders.texture },
      uTiles: { value: this.territory.tiles.texture },
      uPalette: { value: this.territory.palette },
      uClock: { value: 0 },
      uPolitical: { value: 0 },
      uTintNear: { value: 0.14 },
      uStain: { value: 0 },
      uAlt: { value: 0 },
      uGrid: { value: 0 },
      uLocal: { value: 0 },
    } satisfies ShaderMaterial["uniforms"];
    this.groundUniforms = groundUniforms;
    this.ground = new Ground(
      groundUniforms,
      this.width,
      this.height,
      (x, z, size) => this.soil.pavedIn(x, z, size),
    );
    this.scene.add(this.ground.group);
    this.forest = new Forest(
      groundUniforms,
      this.field,
      this.climate,
      this.soil,
    );
    this.scene.add(this.forest.group);
    const frame = chartFrame(this.uniforms, this.width, this.height);
    this.scene.add(frame);
    this.ornaments = new Ornaments(this.uniforms, this.field, ROMAN);
    this.flags = new Flags(this.uniforms);
    this.lettering = new Lettering(new Glyphs());
    this.names = new Names(this.lettering, this, game);
    if (!exploration.complete) this.names.nameTheUnknown(this.field);
    this.scene.add(this.ornaments.mesh, this.flags.mesh, this.lettering.mesh);

    for (let i = 0; i < MAX_PLAYERS; i++) {
      this.colors.push({
        fill: new Color(0.5, 0.5, 0.5),
        border: new Color(0.3, 0.3, 0.3),
      });
    }
    transform.heightAt = (x, z) => this.heightAt(x, z);
    this.relight.draw();
    this.actors = makeActors(this);
    this.resize();

    const lost = (e: Event) => {
      e.preventDefault();
      this.lost = true;
      this.contextLossCount++;
    };
    const restored = () => {
      this.lost = false;
      this.fogVersion = 0;
      this.fogTexture.needsUpdate = true;
      this.relight.draw();
      this.lamps.forget();
      this.onContextRestored?.();
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    this.stopListening = () => {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
    };
  }

  private readonly groundUniforms: Record<string, { value: unknown }> & {
    uClock: { value: number };
    uPolitical: { value: number };
    uStain: { value: number };
    uAlt: { value: number };
    uGrid: { value: number };
    uLocal: { value: number };
  };

  // ---- What the rest of the world asks ----

  heightAt(x: number, z: number): number {
    if (x < 0 || z < 0 || x > this.width || z > this.height) return 0;
    const h = this.field.sample(this.field.height, x, z);
    if (h <= 0 || this.exploration.complete) return h;
    const t = Math.min(1, Math.max(0, (this.exploration.at(x, z) - 0.5) / 0.4));
    return h * t * t * (3 - 2 * t);
  }

  seenAt(x: number, z: number): number {
    return smooth(0.42, 0.58, this.exploration.at(x, z));
  }

  colorOf(smallID: number): { fill: Color; border: Color } {
    return this.colors[smallID] ?? this.colors[0];
  }

  ageOf(smallID: number): number {
    return this.ages[smallID] ?? 0;
  }

  stage(smallID: number, type: UnitType): number {
    return stageOf(type, this.turns[smallID] ?? []);
  }

  bed(id: number, model: BedModel | null): void {
    if (model === null) this.soil.lift(id);
    else
      this.soil.imprint(
        id,
        model.x,
        model.z,
        model.yaw,
        model.scale,
        footprintOf(model.geometry),
        model.wild,
      );
  }

  localPlayer(): number {
    return this.me;
  }

  tilePixels(): number {
    return this.transform.scale;
  }

  tilt(): number {
    return this.transform.tilt();
  }

  get shade(): Scene {
    return this.forest.shade;
  }

  /** Grows when nukes reshape the ground. */
  terrainVersion(): number {
    return this.groundVersion;
  }

  /** Shakes the view for something big at a place. */
  shake(strength: number, x: number, z: number): void {
    if (prefersReducedMotion()) return;
    const away =
      Math.hypot(x - this.transform.x, z - this.transform.z) *
      this.transform.scale;
    this.shaking = Math.max(this.shaking, strength * Math.exp(-away / 900));
  }

  /** Has every shader compiled in the background, so none is waited for in play. */
  async prepare(): Promise<void> {
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  // ---- Frames ----

  /** Holds an hour, for pictures: `session.stage.view.hour = 0.6`. See Daylight. */
  set hour(hour: number | null) {
    this.daylight.held = hour;
  }

  private resize(): void {
    const { width, height } = this.transform.boundingRect();
    this.renderer.setSize(width, height, false);
  }

  /** Draws the world as the camera sees it. `dt` in seconds. */
  draw(dt: number, now: number): void {
    if (this.lost) return;
    const {
      renderer,
      uniforms: u,
      groundUniforms: g,
      transform,
      quality,
    } = this;
    const rect = transform.boundingRect();
    const changed = quality.frame(dt * 1000);
    renderer.getSize(this.size);
    if (changed || this.size.x !== rect.width || this.size.y !== rect.height)
      this.resize();

    this.time += dt;
    this.exploration.frame(dt);
    if (this.fogVersion !== this.exploration.version) {
      this.fogVersion = this.exploration.version;
      this.fogTexture.needsUpdate = true;
      this.revealed = true;
    }
    const { scale } = transform;
    u.uTime.value = this.time;
    u.uTilePixels.value = scale;
    u.uTilt.value = transform.tilt();
    u.uReach.value = transform.reach();
    u.uComplete.value = this.exploration.complete;
    renderer.getDrawingBufferSize(u.uScreen.value);
    const fit = transform.fit();
    g.uClock.value = 1 + ((this.time * STAMPS) % 65534);
    g.uPolitical.value =
      1 -
      smooth(
        Math.log(fit * 1.5),
        Math.log(Math.max(6, fit * 4.2)),
        Math.log(scale),
      );
    g.uStain.value = Math.pow(g.uPolitical.value, 0.6);
    const k = 1 - Math.exp(-dt / 0.06);
    g.uAlt.value = this.alt += (this.altGoal - this.alt) * k;
    g.uGrid.value = this.grid +=
      (Math.max(this.gridGoal, this.altGoal) - this.grid) * k;
    this.glowOwner(k);
    this.inkPaper(dt);
    this.daylight.frame(dt, this.game.ticksSinceStart(), g.uPolitical.value);
    this.lightLamps();

    this.territory.flush();
    if (this.shaking > 0.01) this.quake(dt);
    this.ground.select(this.camera, rect.height, quality.high ? 5 : 8);
    for (const area of this.soil.update()) this.forest.disturb(area);
    this.forest.frame(this.camera, scale, quality.high ? 1 : 0.5);
    this.actors.frame(dt, now);
    this.flags.frame(dt);
    this.names.hide(this.altGoal === 1);
    this.names.frame(
      dt,
      scale,
      transform.leaning(),
      quality.pixelRatio,
      u.uDark.value,
    );
    this.ornaments.mesh.visible = !this.exploration.complete;
    renderer.info.reset();
    renderer.render(this.scene, this.camera);
  }
  private readonly size = new Vector2();

  /** The chart goes dark with the interface, over half a second. */
  private inkPaper(dt: number): void {
    const goal = isDark() ? 1 : 0;
    if (this.dark === goal) return;
    const from = this.dark ?? goal;
    const step = prefersReducedMotion() ? 1 : dt / 0.5;
    this.dark = from + Math.max(-step, Math.min(step, goal - from));
    this.uniforms.uDark.value = this.dark;
  }

  private lightLamps(): void {
    if (this.revealed && this.time - this.revealedAt > 0.5) {
      this.revealed = false;
      this.revealedAt = this.time;
      this.lamps.forget();
    }
    this.lamps.frame(this.uniforms.uLamps.value);
  }
  private revealed = false;
  private revealedAt = 0;

  private quake(dt: number): void {
    const { camera, shaking } = this;
    const swing = (shaking * 7) / this.transform.scale;
    camera.position.x += Math.sin(this.time * 61) * swing;
    camera.position.z += Math.cos(this.time * 47) * swing;
    camera.updateMatrixWorld(true);
    this.shaking *= Math.exp(-dt / 0.22);
  }

  /** Eases the highlight of the hovered owner in and out. */
  private glowOwner(k: number): void {
    for (let i = 1; i < MAX_PLAYERS; i++) {
      const goal = i === this.hovered ? 1 : 0;
      const v = this.highlight[i];
      if (v === goal) continue;
      const next = Math.abs(goal - v) < 0.02 ? goal : v + (goal - v) * k;
      this.highlight[i] = next;
      this.territory.setHighlight(i, next);
    }
  }

  // ---- State from the game ----

  uploadTileAndTrailState(tileState: Uint16Array, _trail: Uint16Array): void {
    this.tileState = tileState;
    this.territory.load(tileState);
    this.actors.onTiles([], tileState);
  }

  uploadLiveDelta(tileState: Uint16Array, changed: readonly number[]): void {
    this.tileState = tileState;
    for (const tile of changed) {
      this.territory.change(
        tile,
        tileState[tile],
        (tileState[tile] & OWNER) === 0 ? 0 : this.time,
      );
    }
    this.actors.onTiles(changed, tileState);
  }

  applyTerrainRects(rects: readonly TerrainRect[], bytes: Uint8Array): void {
    const { width, height, field } = this;
    const area: Rect = { x0: width, y0: height, x1: 0, y1: 0 };
    let at = 0;
    for (const r of rects) {
      for (let y = r.y; y < r.y + r.h; y++) {
        for (let i = y * width + r.x; i < y * width + r.x + r.w; i++, at++) {
          if (field.terrain[i] === bytes[at]) continue;
          field.terrain[i] = bytes[at];
          const x = i % width;
          area.x0 = Math.min(area.x0, x);
          area.x1 = Math.max(area.x1, x + 1);
          area.y0 = Math.min(area.y0, y);
          area.y1 = Math.max(area.y1, y + 1);
        }
      }
    }
    if (area.x1 <= area.x0) return;
    this.relight.draw([field.rebuild(area)]);
    this.territory.load(this.tileState);
    this.groundVersion++;
    this.forest.replant();
  }

  addPlayers(players: PlayerStatic[]): void {
    for (const p of players) this.paint(p.smallID);
  }

  updatePlayerCosmetics(players: PlayerStatic[]): void {
    this.addPlayers(players);
  }

  private readonly hsl = { h: 0, s: 0, l: 0 };

  private paint(id: number): void {
    const p = this.game.playerBySmallID(id);
    if (!p.isPlayer() || id >= MAX_PLAYERS) return;
    const own = this.colors[id];
    if (p.type() === PlayerType.Bot) {
      // Tribes keep to the colors of hide and clay, behind the nations'.
      const v = tileHash(id, 7, 1);
      own.fill.setHSL(
        0.05 + 0.08 * v,
        0.16 + 0.14 * v,
        0.42 + 0.14 * tileHash(id, 3, 2),
        SRGBColorSpace,
      );
    } else {
      // Dyes, not pastels: they have to show on grass and sand alike.
      const { r, g, b } = p.territoryColor().toRgb();
      const hsl = own.fill
        .setRGB(r / 255, g / 255, b / 255, SRGBColorSpace)
        .getHSL(this.hsl, SRGBColorSpace);
      // Ivory and slate stay so: with more color they would pass for another's.
      const gray = hsl.s < 0.3;
      own.fill.setHSL(
        hsl.h,
        gray ? hsl.s : Math.max(0.52, hsl.s * 0.9),
        gray
          ? Math.min(0.7, Math.max(0.36, hsl.l * 0.82))
          : Math.min(0.52, Math.max(0.34, hsl.l * 0.74)),
        SRGBColorSpace,
      );
    }
    own.border.copy(own.fill).multiplyScalar(0.35);
    this.territory.setColor(id, 0, own.fill.r, own.fill.g, own.fill.b);
    this.territory.setColor(id, 1, own.border.r, own.border.g, own.border.b);
  }

  updateRelations(data: Uint8Array, size: number): void {
    for (let id = 1; id < Math.min(MAX_PLAYERS, size); id++) {
      this.territory.setRelation(
        id,
        id === this.me ? 3 : this.me > 0 ? data[this.me * size + id] : 0,
      );
    }
  }

  setLocalPlayerID(id: number): void {
    this.me = id;
    this.groundUniforms.uLocal.value = id;
    if (id > 0) {
      this.territory.setRelation(id, 3);
      this.paint(id);
    }
  }

  setAltView(active: boolean): void {
    this.altGoal = active ? 1 : 0;
  }

  setGridView(active: boolean): void {
    this.gridGoal = active ? 1 : 0;
  }

  setHighlightOwner(ownerID: number): void {
    this.hovered = ownerID;
  }

  updateEpoch(epoch: EpochView, game: GameView): void {
    for (const p of epoch.players.values()) {
      this.ages[p.player] = p.age;
      this.turns[p.player] = p.turns;
      this.territory.setAge(p.player, p.age);
    }
    for (const f of epoch.changedFeatures.length > 0 || this.unnamed
      ? epoch.features.values()
      : []) {
      this.unnamed = false;
      const pad = f.kind === "landmark" ? 7.8 : 2.8;
      if (f.gone) {
        this.forest.release(f.tile);
        this.camps.delete(f.id);
        if (!this.built.has(f.tile)) this.moved(this.field.release(f.tile));
      } else {
        this.forest.clear(f.tile, pad);
        if (f.kind === "village")
          this.camps.set(f.id, {
            ...this.middleOf(f.tile),
            reach: 11,
            strength: 0.6,
            age: 0,
          });
        if (!this.built.has(f.tile))
          this.moved(this.field.level(f.tile, pad, true));
      }
      if (f.kind === "landmark") {
        this.names.setWonder(
          f.id,
          f.name,
          game.x(f.tile) + 0.5,
          game.y(f.tile) + 0.5,
        );
      }
    }
    this.dug();
    this.placeLamps();
    this.actors.updateEpoch(epoch, game);
  }

  setPlayerSpawn(_smallID: number, _x: number, _y: number): void {}

  updateSpawnOverlay(inSpawnPhase: boolean, centers: SpawnCenter[]): void {
    if (!inSpawnPhase) {
      if (this.offered) this.flags.set(false, [], () => 0);
      this.offered = false;
      return;
    }
    this.offered = true;
    const flags: FlagAt[] = [];
    for (const c of centers) {
      flags.push({
        x: c.x,
        z: c.y,
        color: [c.r, c.g, c.b],
        kind: c.isSelf ? 2 : 1,
      });
    }
    this.flags.set(true, flags, (x, z) => this.heightAt(x, z));
  }
  private offered = false;
  private unnamed = true;

  updateNames(
    names: Map<string, NameEntry>,
    players: Map<number, PlayerState>,
    snap: boolean,
    status?: Map<number, PlayerStatusData>,
  ): void {
    this.names.update(names, players, snap, status);
  }

  refreshNames(names: Map<string, PlayerNameStatic>): void {
    this.names.rename(names);
  }

  setAttackTroopLabels(labels: AttackTroopLabel[]): void {
    this.names.setAttacks(labels);
  }

  /** Buildings stand in a clearing, on level ground. */
  private clearSites(units: ReadonlyMap<number, UnitState>): void {
    const { built } = this;
    const before = new Set(built);
    built.clear();
    this.sites.length = 0;
    for (const u of units.values()) {
      if (!u.isActive || !STRUCTURE_TYPES.has(u.unitType)) continue;
      built.add(u.pos);
      before.delete(u.pos);
      const pad = padOf(u.unitType, u.level);
      this.forest.clear(u.pos, pad + 1.2);
      if (u.unitType !== UnitType.Port)
        this.moved(this.field.level(u.pos, pad, true));
      if (!u.underConstruction)
        this.sites.push({
          ...this.middleOf(u.pos),
          reach: pad * 2.2 + 7,
          strength: LAMPS[u.unitType] ?? 0.55,
          age: this.ageOf(u.ownerID),
        });
      this.soil.settle(
        u.pos,
        pad - 1.5,
        u.ownerID,
        u.unitType === UnitType.City ? 6 + Math.min(5, u.level * 0.5) : 0,
      );
    }
    for (const tile of before) {
      this.forest.release(tile);
      this.moved(this.field.release(tile));
      this.soil.leave(tile);
    }
    this.dug();
  }
  private readonly built = new Set<number>();
  private readonly sites: Lamp[] = [];
  private readonly camps = new Map<number, Lamp>();
  private lit = 0;

  private middleOf(tile: number): { x: number; z: number } {
    const x = tile % this.width;
    return { x: x + 0.5, z: (tile - x) / this.width + 0.5 };
  }

  private placeLamps(): void {
    const lamps = [...this.sites, ...this.camps.values()];
    let sum = lamps.length;
    for (const l of lamps)
      sum = (sum * 31 + l.x * 7 + l.z * 4099 + l.age * 17 + l.reach * 8) % 1e9;
    if (sum === this.lit) return;
    this.lit = sum;
    this.lamps.set(lamps);
  }
  private readonly fresh: Rect[] = [];

  private moved(area: Rect | null): void {
    if (area !== null) this.fresh.push(area);
  }

  /** Brings light up to date with ground that was leveled. */
  private dug(): void {
    const { fresh } = this;
    if (fresh.length === 0) return;
    this.relight.draw(fresh.length > 40 ? undefined : fresh);
    fresh.length = 0;
    this.groundVersion++;
  }

  // ---- For the actors ----

  updateUnits = (units: Map<number, UnitState>, tick: number): void =>
    this.actors.updateUnits(units, tick);
  updateStructures = (units: Map<number, UnitState>): void => {
    this.clearSites(units);
    this.actors.updateStructures(units);
  };
  applyDeadUnits = (dead: DeadUnitFx[]): void =>
    this.actors.applyDeadUnits(dead);
  applyConquestEvents = (e: ConquestFx[]): void =>
    this.actors.applyConquestEvents(e);
  applyBonusEvents = (e: BonusEvent[]): void => this.actors.applyBonusEvents(e);
  updateAttackRings = (r: AttackRingInput[]): void =>
    this.actors.updateAttackRings(r);
  updateNukeTelegraphs = (d: NukeTelegraphData[]): void =>
    this.actors.updateNukeTelegraphs(d);
  updateGhostPreview = (d: GhostPreviewData | null): void =>
    this.actors.updateGhostPreview(d);
  updateNukeTrajectory = (d: NukeTrajectoryData | null): void =>
    this.actors.updateNukeTrajectory(d);
  setSelectedUnits = (ids: readonly number[]): void =>
    this.actors.setSelectedUnits(ids);
  showMoveIndicator = (x: number, y: number, owner: number): void =>
    this.actors.showMoveIndicator(x, y, owner);
  triggerBlockedFlash = (x: number, y: number): void =>
    this.actors.triggerBlockedFlash(x, y);
  setSAMAllianceClusters = (c: Map<number, number>): void =>
    this.actors.setSAMAllianceClusters(c);
  setHighlightStructureTypes = (t: string[] | null): void =>
    this.actors.setHighlightStructureTypes(t);
  uploadRailroadState = (d: Uint8Array): void =>
    this.actors.uploadRailroadState(d);
  applyRailroadDust = (t: number[]): void => this.actors.applyRailroadDust(t);

  // ---- What only the strategic view has ----

  setCameraState(): void {}
  flushTileDrip(): void {}
  uploadLiveTrailDelta(): void {}
  updateSpiralRibbons(): void {}
  updatePalette(): void {}
  updateEffectPalette(): void {}
  setPlayerSkin(): void {}
  initSkinAtlas(): void {}
  rebuildTerrain(): void {}
  updateSmallPlayerGlow(): void {}
  setMapLayers(): void {}
  setLayerVisible(): void {}
  setLayerAlpha(): void {}
  markLayerTilesDestroyed(): void {}
  setLayerDestroyedMask(): void {}
  setLocalRailColor(): void {}
  setMouseWorldPos(x: number, y: number): void {
    this.names.setMouse(x, y);
    this.actors.setMouseWorldPos?.(x, y);
  }
  getSettings(): RenderSettings {
    return {} as RenderSettings;
  }

  dispose(): void {
    this.onContextRestored = null;
    this.stopListening();
    this.actors.dispose();
    this.ground.dispose();
    this.forest.dispose();
    this.ornaments.dispose();
    this.flags.dispose();
    this.lettering.dispose();
    this.territory.dispose();
    this.relight.dispose();
    this.lamps.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
