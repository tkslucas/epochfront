import { LANDMARKS, type LandmarkId } from "@openfront/engine-api/epoch/Landmarks";
import { RESOURCES, type ResourceId } from "@openfront/engine-api/epoch/Resources";
import type { Feature } from "@openfront/engine-api/epoch/State";
import { type BufferGeometry, Color } from "three";
import type { EpochView } from "../../../view/EpochView";
import { landmarkModel, resourceModel, villageModel } from "../../models";
import { clamp01, hash, rand, smooth } from "../core/Env";
import { Bed } from "../core/Models";
import { SMOKE, STEAM } from "../fx/Puffs";
import { iconCell } from "../overlay/Atlas";
import { Progress, Shape } from "../overlay/Badges";
import { RANK, symbolSize } from "../overlay/Sizes";
import { breathe } from "./Breath";
import { type Kit, shapeOf } from "./Kit";
import type { Structures } from "./Structures";

const TAN = new Color("#d9b878");
const STONE = new Color("#e9d8ae");

interface Spot {
  feature: Feature;
  x: number;
  y: number;
  z: number;
  yaw: number;
  geometry: BufferGeometry;
  radius: number;
  height: number;
  icon: number;
  color: Color;
  shown: number;
  gone: number;
  /** Something is built on it. */
  covered: boolean;
  nextSmoke: number;
}

/** What the land itself holds: villages, resources, natural wonders. */
export class Features {
  private readonly spots = new Map<number, Spot>();
  private version = -1;

  constructor(private readonly kit: Kit, private readonly structures: Structures) {}

  update(epoch: EpochView): void {
    const { env } = this.kit;
    for (const f of epoch.features.values()) {
      const spot = this.spots.get(f.id);
      const shows = epoch.shows(f);
      if (spot !== undefined) {
        spot.feature = f;
        if (!shows && spot.gone === Infinity) {
          spot.gone = env.time;
          env.context.bed(-1 - f.id, null);
        }
      } else if (shows) this.add(f);
    }
    if (this.version === this.structures.version) return;
    this.version = this.structures.version;
    for (const s of this.spots.values()) {
      if (s.gone !== Infinity) continue;
      s.covered = false;
      for (const site of this.structures.sites.values())
        if (Math.hypot(site.x - s.x, site.z - s.z) < site.radius + s.radius * 0.7) s.covered = true;
      // Numbered below zero, as buildings are above.
      const { geometry, x, z, yaw } = s;
      env.context.bed(-1 - s.feature.id, s.covered ? null : { geometry, x, z, yaw, scale: 1, wild: true });
    }
  }

  private add(f: Feature): void {
    const { env } = this.kit;
    const { width } = env.context;
    const geometry = f.kind === "village" ? villageModel((f.id % 3) as 0 | 1 | 2) : f.kind === "resource" ? resourceModel(f.what as ResourceId) : landmarkModel(f.what as LandmarkId);
    const { radius, height } = shapeOf(geometry);
    const resource = f.kind === "resource" ? RESOURCES.find((r) => r.id === f.what) : undefined;
    const landmark = f.kind === "landmark" ? LANDMARKS.find((l) => l.id === f.what) : undefined;
    const x = (f.tile % width) + 0.5;
    const z = Math.floor(f.tile / width) + 0.5;
    this.spots.set(f.id, {
      feature: f,
      x,
      y: Math.max(0, env.heightAt(x, z)),
      z,
      yaw: f.kind === "landmark" ? 0 : (hash(f.id + 77) - 0.5) * 1.2,
      geometry,
      radius,
      height,
      icon: iconCell(resource?.icon ?? landmark?.icon ?? "three-huts"),
      color: resource !== undefined ? new Color(resource.color) : landmark !== undefined ? STONE : TAN,
      shown: env.tick > 5 ? env.time : -10,
      gone: Infinity,
      covered: false,
      nextSmoke: 0,
    });
    this.version = -1;
  }

  resettle(): void {
    for (const s of this.spots.values()) s.y = Math.max(0, this.kit.env.heightAt(s.x, s.z));
  }

  frame(): void {
    const { env, models, shadows, badges, fx } = this.kit;
    const now = env.time;
    for (const s of this.spots.values()) {
      const leaving = clamp01((now - s.gone) / 0.9);
      if (leaving >= 1) {
        this.spots.delete(s.feature.id);
        continue;
      }
      const px = env.pixelsAt(s.x, s.y, s.z);
      const seen = env.visible(s.x, s.y + s.height * 0.4, s.z, Math.max(s.radius * 1.8, s.height)) ? env.seenAt(s.x, s.z) : 0;
      if (seen <= 0) {
        models.expect(s.geometry);
        continue;
      }
      const { kind } = s.feature;
      const landmark = kind === "landmark";
      const show = 1 - (landmark ? smooth(1.3, 1.9, px) : smooth(2.6, 3.6, px));
      const arrive = clamp01((now - s.shown) / 0.6);
      const here = seen * (1 - leaving) * (arrive * (2 - arrive));
      if (show < 1 && !s.covered) {
        const big = Math.min(landmark ? 2 : kind === "village" ? 1.9 : 1.4, Math.max(1, (landmark ? 60 : kind === "village" ? 30 : 20) / (2 * s.radius * px)));
        const size = big * (1 - show) * here;
        const d = models.at(s.x, s.y, s.z, s.yaw, size, s.color);
        d.squash = 1 + leaving * 0.4;
        d.bed = Bed.Wild;
        d.flash = (1 - arrive) * 0.8 + leaving;
        models.push(s.geometry, px);
        if (px > 3) shadows.cast(s.x, s.z, s.radius * size * 0.85, s.height * size * 0.5, 0.36);
        this.smoke(s, size, px);
        breathe(this.kit, s.geometry, s.x, s.y, s.z, s.yaw, size, px);
      }
      // Up close the model speaks for itself.
      const badge = s.covered ? smooth(1.2, 1.8, px) * (1 - smooth(14, 20, px)) : show;
      if (badge > 0.02) {
        const size = symbolSize(RANK[kind], px);
        const aside = s.covered ? size * 0.9 : 0;
        const far = kind === "resource" ? smooth(0.6, 1, px) : kind === "village" ? smooth(0.3, 0.5, px) : 1;
        badges.badge(s.x, s.y, s.z, -aside, size, landmark ? Shape.Golden : kind === "resource" ? Shape.Tilted : Shape.Round, s.icon, s.color, badge * far, 0, 0, -1, Progress.Building, here);
      }
      if (landmark) {
        if (px > 3 && Math.random() < env.dt * 0.35) fx.glint(s.x, s.y + s.height * rand(0.2, 0.9), s.z, 1, s.radius * 0.6);
      }
    }
  }

  private smoke(s: Spot, size: number, px: number): void {
    const { env, fx } = this.kit;
    if (px < 5 || env.time < s.nextSmoke) return;
    const { smoke } = shapeOf(s.geometry);
    s.nextSmoke = env.time + (smoke.length === 0 ? 9 : rand(0.35, 0.8));
    if (smoke.length === 0) return;
    const [lx, ly, lz] = smoke[Math.floor(Math.random() * smoke.length)];
    const c = Math.cos(s.yaw);
    const n = Math.sin(s.yaw);
    const hot = s.feature.what === "volcano";
    fx.puffs.puff(s.x + (lx * c + lz * n) * size, s.y + ly * size, s.z + (-lx * n + lz * c) * size, 0.1, rand(0.9, hot ? 1.5 : 2.2), 0.05, rand(2, 3.4), 0.12, rand(0.35, 0.7) * size, hot ? 0.5 : 0, hot ? SMOKE : STEAM, 0.5);
  }
}
