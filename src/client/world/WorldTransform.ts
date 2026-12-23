import { Cell } from "@openfront/engine-api/game/GameTypes";
import type { EventBus } from "@openfront/shared/EventBus";
import { PerspectiveCamera } from "three";
import { type DragEvent, ZOOM_DELTA_DIVISOR, type ZoomEvent } from "../InputHandler";
import {
  type GoToPlayerEvent,
  type GoToPositionEvent,
  type GoToUnitEvent,
  TransformHandler,
} from "../TransformHandler";
import type { UserSettings } from "../UserSettings";
import type { GameView } from "../view";
import { PEAK } from "./terrain/Field";

const FOV = 30;
const HALF = Math.tan((FOV * Math.PI) / 360);
const DEEPEST = (52 * Math.PI) / 180;
/** Screen pixels a tile covers when the camera is all the way in. */
const CLOSEST = 34;
/** Zoom at which the tilt is complete. */
const TILTED = 7;
/** Seconds to cover most of a zoom step. */
const ZOOM_EASE = 0.075;
const GLIDE = 0.16;

interface Flight {
  x: number;
  z: number;
  scale: number;
  fromX: number;
  fromZ: number;
  fromScale: number;
  time: number;
  length: number;
}

const ease = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;

/**
 * The camera over the tabletop: it looks at a point on the ground from the
 * south, leaning in as it comes closer. Flat on its back it is exactly the
 * strategic view's camera, so both views share it.
 */
export class WorldTransform extends TransformHandler {
  /** Ground the middle of the screen looks at, in tiles. */
  x: number;
  z: number;
  readonly camera = new PerspectiveCamera(FOV, 1, 1, 10000);
  /** Height of the drawn ground; the flat view has none. */
  heightAt: (x: number, z: number) => number = () => 0;
  /** Off in the strategic view, which can't tilt. */
  canTilt = true;

  private angle = 0;
  private lean = 0;
  private sin = 0;
  private cos = 1;
  private flight: Flight | null = null;
  private zoom: { x: number; y: number; at: { x: number; y: number; z: number }; to: number } | null = null;
  private velocityX = 0;
  private velocityZ = 0;
  private draggedAt = 0;
  private lastDrag = 0;
  private pointerX = 0;
  private pointerY = 0;
  private pointers = 0;
  private readonly cleanups: (() => void)[] = [];

  constructor(
    private readonly world: GameView,
    bus: EventBus,
    private readonly surface: HTMLElement,
    private readonly settings: UserSettings,
  ) {
    super(world, bus, surface);
    this.x = world.width() / 2;
    this.z = world.height() / 2;
    this.lean = settings.toggle("tilt") ? 1 : 0;
    const track = (e: PointerEvent) => {
      if (e.type === "pointerdown") this.pointers = e.isPrimary ? 1 : this.pointers + 1;
      if (e.type === "pointerup" || e.type === "pointercancel") {
        this.pointers = Math.max(0, this.pointers - 1);
        this.release();
        return;
      }
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
    };
    // Capturing, so a drag's handler finds the pointer where it is now.
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const) {
      window.addEventListener(type, track, true);
      this.cleanups.push(() => window.removeEventListener(type, track, true));
    }
    this.update(0);
  }

  dispose(): void {
    for (const off of this.cleanups) off();
  }

  // ---- The camera ----

  private get smallest(): number {
    return Math.min(1, Math.max(0.1, this.fit() * 0.82));
  }

  private angleFor(scale: number): number {
    const from = Math.log(Math.min(this.smallest * 1.5, TILTED / 2));
    const t = (Math.log(scale) - from) / (Math.log(TILTED) - from);
    const s = Math.min(1, Math.max(0, t));
    return DEEPEST * this.lean * s * s * (3 - 2 * s);
  }

  /** 0 looking straight down to 1 at the deepest tilt. */
  tilt(): number {
    return this.angle / DEEPEST;
  }

  /** The tilt in radians. */
  leaning(): number {
    return this.angle;
  }

  /** Scale at which the whole map just fits. */
  fit(): number {
    const { width, height } = this.boundingRect();
    return Math.min(width / this.world.width(), height / this.world.height());
  }

  /** Distance from the eye to the ground it looks at. */
  reach(): number {
    return this.boundingRect().height / (2 * HALF * this.scale);
  }

  /** Moves on by `dt` seconds and places the camera. */
  update(dt: number): void {
    const wanted = this.canTilt && this.settings.toggle("tilt") ? 1 : 0;
    if (dt > 0 && this.lean !== wanted) {
      const k = 1 - Math.exp(-dt / 0.14);
      this.lean += (wanted - this.lean) * k;
      if (Math.abs(this.lean - wanted) < 0.002) this.lean = wanted;
    }
    if (!this.canTilt) this.lean = 0;
    if (this.flight !== null) this.fly(this.flight, dt);
    else if (this.zoom !== null) this.zoomOn(dt);
    else if (this.velocityX !== 0 || this.velocityZ !== 0) this.glide(dt);
    this.clamp();
    this.place();
  }

  private place(): void {
    this.angle = this.angleFor(this.scale);
    this.sin = Math.sin(this.angle);
    this.cos = Math.cos(this.angle);
    const rect = this.boundingRect();
    const reach = this.reach();
    const { camera } = this;
    camera.aspect = rect.width / Math.max(1, rect.height);
    camera.near = Math.max(1, reach * 0.35 - PEAK);
    camera.far = reach * 3.2 + 60;
    camera.position.set(this.x, reach * this.cos, this.z + reach * this.sin);
    camera.rotation.set(this.angle - Math.PI / 2, 0, 0);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    // The strategic view reads its place from these.
    this.offsetX = this.x - this.world.width() / 2 - (rect.width - this.world.width()) / (2 * this.scale);
    this.offsetY = this.z - this.world.height() / 2 - (rect.height - this.world.height()) / (2 * this.scale);
  }

  // ---- Between screen and ground ----

  /** Where a canvas point's ray crosses the height `y`, for a view at 0, 0. */
  private cross(canvasX: number, canvasY: number, y: number): { x: number; z: number } {
    const rect = this.boundingRect();
    const h = rect.height;
    const u = ((canvasX - rect.width / 2) / (h / 2)) * HALF;
    const v = ((h / 2 - canvasY) / (h / 2)) * HALF;
    const reach = this.reach();
    // Forward is (0, -cos, -sin), up is (0, sin, -cos).
    const dy = -this.cos + v * this.sin;
    const dz = -this.sin - v * this.cos;
    const t = (reach * this.cos - y) / -dy;
    return { x: u * t, z: reach * this.sin + dz * t };
  }

  /** The drawn ground under a point of the screen, height included. */
  pick(screenX: number, screenY: number): { x: number; y: number; z: number } {
    const rect = this.boundingRect();
    const cx = screenX - rect.left;
    const cy = screenY - rect.top;
    const low = this.cross(cx, cy, 0);
    const high = this.cross(cx, cy, PEAK + 0.5);
    const dx = low.x - high.x;
    const dz = low.z - high.z;
    const steps = Math.min(160, Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.45)));
    let before = 0;
    let after = 1;
    const above = (t: number): number =>
      (PEAK + 0.5) * (1 - t) -
      this.heightAt(this.x + high.x + dx * t, this.z + high.z + dz * t);
    for (let i = 1; i <= steps; i++) {
      after = i / steps;
      if (above(after) <= 0) break;
      before = after;
    }
    for (let i = 0; i < 18; i++) {
      const mid = (before + after) / 2;
      if (above(mid) <= 0) after = mid;
      else before = mid;
    }
    return {
      x: this.x + high.x + dx * after,
      y: (PEAK + 0.5) * (1 - after),
      z: this.z + high.z + dz * after,
    };
  }

  /** Screen position of a point in the world. */
  project(x: number, y: number, z: number): { x: number; y: number } {
    const rect = this.boundingRect();
    const reach = this.reach();
    const dx = x - this.x;
    const dy = y - reach * this.cos;
    const dz = z - this.z - reach * this.sin;
    const depth = Math.max(0.001, -dy * this.cos - dz * this.sin);
    const up = dy * this.sin - dz * this.cos;
    const k = rect.height / 2 / HALF / depth;
    return {
      x: rect.left + rect.width / 2 + dx * k,
      y: rect.top + rect.height / 2 - up * k,
    };
  }

  /** Puts a point of the world under a point of the screen. */
  private pin(at: { x: number; y: number; z: number }, screenX: number, screenY: number): void {
    const rect = this.boundingRect();
    const c = this.cross(screenX - rect.left, screenY - rect.top, at.y);
    this.x = at.x - c.x;
    this.z = at.z - c.z;
  }

  override screenToWorldCoordinatesFloat(screenX: number, screenY: number): { x: number; y: number } {
    const { top, height } = this.boundingRect();
    const up = (1 - (2 * (screenY - top)) / height) * HALF;
    // Level with the eye or above it there is no ground.
    if (up * this.sin >= this.cos) return { x: NaN, y: NaN };
    const p = this.pick(screenX, screenY);
    return { x: p.x, y: p.z };
  }

  override screenToWorldCoordinates(screenX: number, screenY: number): Cell {
    const p = this.pick(screenX, screenY);
    return new Cell(Math.floor(p.x), Math.floor(p.z));
  }

  override worldToScreenCoordinates(cell: Cell): { x: number; y: number } {
    return this.project(cell.x, this.heightAt(cell.x, cell.y), cell.y);
  }

  override worldToCanvasCoordinates(cell: Cell): { x: number; y: number } {
    const p = this.worldToScreenCoordinates(cell);
    return this.screenToCanvasCoordinates(p.x, p.y);
  }

  override screenBoundingRect(): [Cell, Cell] {
    const { width, height } = this.boundingRect();
    const a = this.cross(0, 0, 0);
    const b = this.cross(width, 0, 0);
    const c = this.cross(0, height, 0);
    return [
      new Cell(Math.floor(this.x + Math.min(a.x, c.x)), Math.floor(this.z + a.z)),
      new Cell(Math.floor(this.x + Math.max(b.x, -c.x)), Math.floor(this.z + c.z)),
    ];
  }

  override isOnScreen(cell: Cell): boolean {
    const rect = this.boundingRect();
    const p = this.worldToScreenCoordinates(cell);
    return p.x > rect.left && p.x < rect.right && p.y > rect.top && p.y < rect.bottom;
  }

  override screenCenter(): { screenX: number; screenY: number } {
    return { screenX: Math.floor(this.x), screenY: Math.floor(this.z) };
  }

  // ---- Moving ----

  override onZoom(event: ZoomEvent): void {
    this.flight = null;
    this.velocityX = this.velocityZ = 0;
    const from = this.zoom?.to ?? this.scale;
    const to = from / Math.max(0.2, 1 + event.delta / ZOOM_DELTA_DIVISOR);
    this.zoom = {
      x: event.x,
      y: event.y,
      at: this.pick(event.x, event.y),
      to: Math.max(this.smallest, Math.min(CLOSEST, to)),
    };
    this.markChanged();
  }

  private zoomOn(dt: number): void {
    const zoom = this.zoom!;
    const left = Math.log(zoom.to / this.scale);
    this.scale *= Math.exp(left * (1 - Math.exp(-dt / ZOOM_EASE)));
    if (Math.abs(left) < 0.002) this.scale = zoom.to;
    this.place();
    this.pin(zoom.at, zoom.x, zoom.y);
    if (this.scale === zoom.to) this.zoom = null;
  }

  override onMove(event: DragEvent): void {
    this.flight = null;
    this.finishZoom();
    const rect = this.boundingRect();
    const held = this.pointers === 1;
    const toX = held ? this.pointerX : rect.left + rect.width / 2;
    const toY = held ? this.pointerY : rect.top + rect.height / 2;
    const { x, z } = this;
    this.pin(this.pick(toX - event.deltaX, toY - event.deltaY), toX, toY);
    this.clamp();
    this.place();

    const now = performance.now();
    const dt = Math.max(4, now - this.lastDrag) / 1000;
    if (dt > 0.12) this.velocityX = this.velocityZ = 0;
    else if (held) {
      const k = Math.min(1, dt / 0.045);
      this.velocityX += ((this.x - x) / dt - this.velocityX) * k;
      this.velocityZ += ((this.z - z) / dt - this.velocityZ) * k;
    }
    this.lastDrag = now;
    this.draggedAt = held ? now : 0;
    this.markChanged();
  }

  /** Dragging while a zoom settles keeps what is left of the zoom. */
  private finishZoom(): void {
    if (this.zoom === null) return;
    this.scale = this.zoom.to;
    this.place();
    this.pin(this.zoom.at, this.zoom.x, this.zoom.y);
    this.zoom = null;
  }

  private release(): void {
    if (performance.now() - this.lastDrag > 60) this.velocityX = this.velocityZ = 0;
    this.draggedAt = 0;
  }

  private glide(dt: number): void {
    if (this.draggedAt !== 0 && this.pointers > 0) return;
    this.x += this.velocityX * dt;
    this.z += this.velocityZ * dt;
    const k = Math.exp(-dt / GLIDE);
    this.velocityX *= k;
    this.velocityZ *= k;
    if (Math.hypot(this.velocityX, this.velocityZ) * this.scale < 4) {
      this.velocityX = this.velocityZ = 0;
    }
  }

  /** Smoothly to a place, pulling back on the way when it is far. */
  flyTo(x: number, z: number, scale: number = this.scale): void {
    this.zoom = null;
    this.velocityX = this.velocityZ = 0;
    const away = Math.hypot(x - this.x, z - this.z) * Math.min(scale, this.scale);
    const zooming = Math.abs(Math.log(scale / this.scale));
    this.flight = {
      x,
      z,
      scale: Math.max(this.smallest, Math.min(CLOSEST, scale)),
      fromX: this.x,
      fromZ: this.z,
      fromScale: this.scale,
      time: 0,
      length: Math.min(1.7, 0.45 + away / 2600 + zooming * 0.32),
    };
    this.markChanged();
  }

  private fly(f: Flight, dt: number): void {
    f.time += dt;
    const t = Math.min(1, f.time / f.length);
    const k = ease(t);
    const away = Math.hypot(f.x - f.fromX, f.z - f.fromZ) * Math.min(f.fromScale, f.scale);
    const dip = Math.min(0.9, Math.max(0, Math.log(away / 1400))) * Math.sin(Math.PI * k);
    this.scale = Math.exp(Math.log(f.fromScale) * (1 - k) + Math.log(f.scale) * k - dip);
    // Ground covered at an even pace on screen while the zoom changes.
    const ratio = f.scale / f.fromScale;
    const s = Math.abs(ratio - 1) < 0.01 ? k : (1 - Math.pow(ratio, -k)) / (1 - 1 / ratio);
    this.x = f.fromX + (f.x - f.fromX) * s;
    this.z = f.fromZ + (f.z - f.fromZ) * s;
    if (t >= 1) this.flight = null;
  }

  override onGoToPlayer(event: GoToPlayerEvent): void {
    const at = event.player.nameLocation();
    if (at) this.flyTo(at.x, at.y, event.zoom);
  }

  override onGoToPosition(event: GoToPositionEvent): void {
    this.flyTo(event.x, event.y);
  }

  override onGoToUnit(event: GoToUnitEvent): void {
    const tile = event.unit.lastTile();
    this.flyTo(this.world.x(tile), this.world.y(tile));
  }

  override centerCamera(): void {
    const at = this.world.myPlayer()?.nameLocation();
    if (at) this.flyTo(at.x, at.y);
  }

  override override(x = 0, y = 0, s = 1): void {
    this.flight = null;
    this.zoom = null;
    this.velocityX = this.velocityZ = 0;
    this.scale = s;
    const { width, height } = this.boundingRect();
    this.x = x + this.world.width() / 2 + (width - this.world.width()) / (2 * s);
    this.z = y + this.world.height() / 2 + (height - this.world.height()) / (2 * s);
    this.place();
    this.markChanged();
  }

  /** Looks at a tile at once. */
  lookAt(x: number, z: number, scale: number): void {
    this.flight = null;
    this.zoom = null;
    this.velocityX = this.velocityZ = 0;
    this.scale = Math.max(this.smallest, Math.min(CLOSEST, scale));
    this.x = x;
    this.z = z;
    this.clamp();
    this.place();
    this.markChanged();
  }

  override updateCanvasBoundingRect(): void {
    super.updateCanvasBoundingRect();
    if (this.camera !== undefined) this.place();
  }

  private clamp(): void {
    this.x = Math.max(0, Math.min(this.world.width(), this.x));
    this.z = Math.max(0, Math.min(this.world.height(), this.z));
  }

  private markChanged(): void {
    (this as unknown as { changed: boolean }).changed = true;
  }
}
