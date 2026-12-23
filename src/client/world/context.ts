import type { UnitType } from "@openfront/engine-api/game/GameTypes";
import type { Config } from "@openfront/engine-lib/configuration/Config";
import type {
  BufferGeometry,
  Color,
  Matrix4,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector3,
  WebGLRenderer,
} from "three";
import type { MapView } from "../Painter";
import type { GameView } from "../view";

export interface BedModel {
  readonly geometry: BufferGeometry;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
  /** Part of the land itself: only its shade falls on the ground. */
  readonly wild: boolean;
}

/** What the ground offers to everything that stands on it. */
export interface WorldContext {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly config: Config;
  readonly game: GameView;
  readonly width: number;
  readonly height: number;
  /** Toward the sun, normalised. */
  readonly sun: Vector3;
  /** Uniforms every material shares; same objects for the renderer's life. */
  readonly uniforms: {
    uTime: { value: number };
    uSun: { value: Vector3 };
    uSunColor: { value: Color };
    uSkyColor: { value: Color };
    uFogMap: { value: unknown }; // explored mask texture, r = 0 unseen .. 1 seen
    uMapSize: { value: { x: number; y: number } };
    /** r = height as if all were seen; the ground drawn is lower at the paper's edge. */
    uHeightMap: { value: Texture };
    /** r wet, g warm, b woods, a variation; the scale maps x and z to it. */
    uClimate: { value: Texture };
    uClimateScale: { value: { x: number; y: number } };
    /** The sun's depth map of all that stands here: the actors fill it, the ground reads it. */
    uShadowMap: { value: Texture | null };
    uShadowMatrix: { value: Matrix4 };
    uShadowOn: { value: number };
    /** Distance from the eye to the middle of the view, and how much it leans: for haze. */
    uReach: { value: number };
    uTilt: { value: number };
  };
  /** Height of the ground in world units; water is 0. */
  heightAt(x: number, z: number): number;
  /** 0 unseen to 1 seen, as drawn right now. */
  seenAt(x: number, z: number): number;
  /** Has the ground come up to a model that stands on it, until told with null that it's gone. */
  bed(id: number, model: BedModel | null): void;
  /** Fill and border color of a player, by smallID. Live objects. */
  colorOf(smallID: number): { fill: Color; border: Color };
  ageOf(smallID: number): number;
  /** Whether their technology has made something else of a building. */
  /** How many of its turns this building of theirs has taken. */
  stage(smallID: number, type: UnitType): number;
  localPlayer(): number;
  /** Screen pixels a tile covers at the center of the view. */
  tilePixels(): number;
  /** 0 looking straight down to 1 at the deepest tilt. */
  tilt(): number;
  /** Grows whenever nukes reshape the ground. */
  terrainVersion(): number;
  /** Shakes the view, less the farther off the place is. */
  shake(strength: number, x: number, z: number): void;
  readonly quality: { high: boolean; pixelRatio: number };
  /** What grows on the ground, for the sun's depth map. */
  readonly shade?: Scene;
}

/** The part of MapView each half takes care of. */
export type ActorsView = Pick<
  MapView,
  | "updateUnits"
  | "updateStructures"
  | "applyDeadUnits"
  | "applyConquestEvents"
  | "applyBonusEvents"
  | "updateAttackRings"
  | "updateNukeTelegraphs"
  | "updateGhostPreview"
  | "updateNukeTrajectory"
  | "setSelectedUnits"
  | "showMoveIndicator"
  | "triggerBlockedFlash"
  | "setSAMAllianceClusters"
  | "setHighlightStructureTypes"
  | "uploadRailroadState"
  | "applyRailroadDust"
> & {
  /** Features, wonders, ages and moments after each tick. */
  updateEpoch: NonNullable<MapView["updateEpoch"]>;
  /** Tiles that changed hands this tick, for the armies at the front. */
  onTiles(changed: readonly number[], tileState: Uint16Array): void;
  /** The cursor, in tiles. */
  setMouseWorldPos?(x: number, y: number): void;
  /** Every frame, before drawing. `dt` in seconds. */
  frame(dt: number, now: number): void;
  dispose(): void;
};
