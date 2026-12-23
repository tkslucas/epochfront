import { WEAPONS } from "@openfront/engine-api/epoch/Structures";
import { WONDERS } from "@openfront/engine-api/epoch/Wonders";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { lineOf } from "@openfront/engine-lib/epoch/Shots";
import { type BufferGeometry, Color, type Group, type ShaderMaterial } from "three";
import type { AttackRingInput, GhostPreviewData, NukeTelegraphData, NukeTrajectoryData } from "../../../render/types";
import { GRAND, hasStructureModel, structureModel, unitModel, wonderModel } from "../../models";
import { bake } from "../../models/kit/Bake";
import { clamp01 } from "../core/Env";
import { modelMaterial } from "../core/Models";
import { Stream } from "../core/Stream";
import { Arc } from "../overlay/Arc";
import { Disc } from "../overlay/Rings";
import { type Kit, shapeOf } from "./Kit";
import type { Rails } from "./Rails";
import type { Structures } from "./Structures";

type Tone = readonly [number, number, number];
const GREEN: Tone = [0.34, 1, 0.42];
const AMBER: Tone = [1, 0.66, 0.16];
const RED: Tone = [1, 0.16, 0.1];
const BLAST: Tone = [1, 0.27, 0.08];
/** Own, allied, hostile. */
const RELATION: readonly Tone[] = [[0.4, 1, 0.45], [1, 0.82, 0.25], [1, 0.16, 0.1]];
const TAU = Math.PI * 2;
const WHITE = new Color(1, 1, 1);
const STRIKES: ReadonlySet<string> = new Set([UnitType.AtomBomb, UnitType.HydrogenBomb, UnitType.MIRV]);

interface Dome {
  x: number;
  z: number;
  r: number;
  relation: 0 | 1 | 2;
  /** Free stretches of its rim, as [from, to] pairs. */
  arcs: number[];
}

export const formatGold = (n: number): string => {
  const a = Math.abs(n);
  if (a >= 9_950_000) return `${Math.round(a / 1e6)}M`;
  if (a >= 995_000) return `${(a / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (a >= 9_950) return `${Math.round(a / 1000)}K`;
  if (a >= 995) return `${(a / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(a));
};

/** What a player is about to do, and what others are doing to them. */
export class Orders {
  private ghost: GhostPreviewData | null = null;
  private way: NukeTrajectoryData | null = null;
  private telegraphs: readonly NukeTelegraphData[] = [];
  private attacks: readonly AttackRingInput[] = [];
  private readonly arc: Arc;
  private readonly material: ShaderMaterial;
  private readonly models = new Map<BufferGeometry, Stream>();
  private domes: Dome[] = [];
  private domesAt = -1;
  private domesFrom = -1;
  private gx = 0;
  private gz = 0;
  private shownAt = 0;

  constructor(private readonly kit: Kit, private readonly group: Group, private readonly structures: Structures, private readonly rails: Rails) {
    this.arc = new Arc(kit.env, group);
    this.material = modelMaterial(kit.env, { ghost: true });
  }

  setGhost(data: GhostPreviewData | null): void {
    if (data !== null && (this.ghost === null || this.ghost.ghostType !== data.ghostType)) {
      this.shownAt = this.kit.env.time;
      this.gx = data.tileX;
      this.gz = data.tileY;
    }
    const other = this.ghost?.ghostType !== data?.ghostType;
    this.ghost = data;
    if (other) this.aim();
    this.rails.preview(data);
  }

  setTrajectory(data: NukeTrajectoryData | null): void {
    this.way = data;
    this.aim();
  }

  private aim(): void {
    const g = this.ghost;
    this.arc.set(this.way, g?.ghostType === UnitType.AtomBomb ? this.weaponOf(g.ownerID) : null);
  }

  private weaponOf(owner: number): number {
    return this.kit.env.context.stage(owner, UnitType.AtomBomb);
  }

  /** What a stone, a ball or a row of bombs would hit, and how far each launcher reaches. */
  private shot(owner: number, x: number, z: number, tone: Tone, px: number): void {
    const { env, fx } = this.kit;
    const { rings } = fx;
    const def = WEAPONS[this.weaponOf(owner)];
    for (const s of this.structures.sites.values()) {
      if (s.type !== UnitType.MissileSilo || s.owner !== owner || s.building || s.fell !== Infinity) continue;
      if (env.visible(s.x, 0, s.z, def.reach)) rings.ring(s.x, s.z, def.reach, 0.4, 1, 0.86, 0.5, 0.95, 9, 1.5, 2.4);
    }
    const way = this.way;
    const from = way === null ? { x, y: z } : { x: way.p0x + 0.5, y: way.p0y + 0.5 };
    if (def.line > 0 && way === null) return;
    this.row(lineOf(def, from, { x, y: z }), def.radius, (cx, cz) => {
      rings.disc(Disc.Hatch, cx, cz, def.radius, ...tone, 0.6, 0, Math.max(2.5, 9 / px), 0);
      rings.disc(Disc.Reach, cx, cz, def.radius, ...tone, 0.45);
      rings.ring(cx, cz, def.radius, 0.25, ...tone, 1, 0, 0, 2.6);
    });
  }

  /** Each spot of a row of bombs; one for anything else. */
  private row(l: { ax: number; ay: number; bx: number; by: number }, radius: number, each: (x: number, z: number) => void): void {
    const n = Math.round(Math.hypot(l.bx - l.ax, l.by - l.ay) / (radius * 1.75));
    for (let i = 0; i <= n; i++) {
      const k = n === 0 ? 0 : i / n;
      each(l.ax + (l.bx - l.ax) * k, l.ay + (l.by - l.ay) * k);
    }
  }

  setTelegraphs(data: readonly NukeTelegraphData[]): void {
    this.telegraphs = data;
  }

  setAttacks(rings: readonly AttackRingInput[]): void {
    this.attacks = rings;
  }

  move(x: number, z: number, owner: number): void {
    const { env, fx } = this.kit;
    const c = env.context.colorOf(owner).fill;
    const r = Math.max(4, 30 / env.pixelsAt(x, 0, z));
    fx.rings.own = true;
    fx.rings.mark(Disc.Chevrons, x + 0.5, z + 0.5, r, r, 0.9, c.r * 0.5 + 0.55, c.g * 0.5 + 0.5, c.b * 0.5 + 0.4, 1);
    fx.rings.mark(Disc.Ripple, x + 0.5, z + 0.5, r * 0.7, r * 0.9, 1.1, 1, 0.95, 0.8, 0.8);
    fx.rings.own = false;
  }

  blocked(x: number, z: number): void {
    const { env, fx } = this.kit;
    const r = Math.max(2.4, 17 / env.pixelsAt(x, 0, z));
    fx.rings.own = true;
    fx.rings.mark(Disc.Cross, x + 0.5, z + 0.5, r * 1.25, r, 0.75, ...RED, 1);
    fx.rings.wave(x + 0.5, z + 0.5, r * 0.6, r * 1.6, r * 0.3, 0.6, ...RED, 0.9, 0.3);
    fx.rings.own = false;
  }

  frame(): void {
    for (const s of this.models.values()) s.begin();
    const { rings } = this.kit.fx;
    rings.own = true;
    this.build();
    this.arc.frame(rings);
    rings.own = false;
    this.threats();
    this.shields();
    for (const s of this.models.values()) s.end();
  }

  private build(): void {
    const g = this.ghost;
    if (g === null) return;
    const { env, fx, labels } = this.kit;
    const { rings } = fx;
    const { context } = env;
    const { width, config, game } = context;
    const type = g.ghostType as UnitType;
    // Slides between tiles instead of jumping.
    const k = Math.min(1, env.dt * 26);
    this.gx += (g.tileX - this.gx) * k;
    this.gz += (g.tileY - this.gz) * k;
    if (Math.hypot(g.tileX - this.gx, g.tileY - this.gz) > 40) {
      this.gx = g.tileX;
      this.gz = g.tileY;
    }
    const fixed = g.upgradeTargetTile;
    const x = (fixed !== null ? fixed % width : this.gx) + 0.5;
    const z = (fixed !== null ? Math.floor(fixed / width) : this.gz) + 0.5;
    const y = Math.max(0, env.heightAt(x, z));
    const tone: Tone = g.canUpgrade ? AMBER : g.canBuild ? GREEN : RED;
    const px = env.pixelsAt(x, y, z);
    const strike = STRIKES.has(type);
    const intro = clamp01((env.time - this.shownAt) / 0.18);

    if (strike) {
      const size = type === UnitType.MIRV || type === UnitType.AtomBomb ? null : config.nukeMagnitudes(type);
      const warn: Tone = g.rangeWarning === "traitor" ? (Math.sin(env.time * 14) > 0 ? RED : AMBER) : g.rangeWarning === "breaksAlliance" ? AMBER : g.canBuild ? BLAST : RED;
      const far = g.rangeRadius > 0 ? g.rangeRadius : (size?.outer ?? 0);
      if (size !== null) {
        rings.disc(Disc.Hatch, x, z, far, ...warn, 0.55, 0, Math.max(2.5, 9 / px), size.inner / far);
        rings.disc(Disc.Reach, x, z, size.inner, ...warn, 0.7);
        rings.ring(x, z, size.inner, 0.3, ...warn, 1, 0, 0, 3.4);
        rings.ring(x, z, far, 0.2, ...warn, 1, 6, 4, 2.8);
      }
      if (type === UnitType.AtomBomb) this.shot(g.ownerID, x, z, warn, px);
      const cross = Math.max(1.5, 12 / px);
      rings.disc(Disc.Chevrons, x, z, cross * 2.4, ...warn, 1, 0.45 + Math.sin(env.time * 5) * 0.1);
    } else {
      const geometry = this.modelOf(type, g, fixed);
      const shape = shapeOf(geometry);
      const size = Math.min(2.2, Math.max(type === UnitType.Wonder ? GRAND : 1, 34 / (2 * shape.radius * px))) * (0.6 + 0.4 * intro);
      const lift = fixed !== null ? 0 : 0.15 + Math.sin(env.time * 3) * 0.05;
      const u = this.material.uniforms.uGhost.value as { x: number; y: number; z: number; w: number };
      u.x = tone[0];
      u.y = tone[1];
      u.z = tone[2];
      u.w = g.canBuild || g.canUpgrade ? 0.82 : 0.6;
      this.model(geometry, x, y + lift, z, size, g.ownerID);
      const foot = shape.radius * size * 1.08;
      rings.ring(x, z, foot, 0.18, ...tone, 1, 0, 0, 2.2);
      rings.disc(Disc.Reach, x, z, foot, ...tone, 0.35);
      const owner = game.playerBySmallID(g.ownerID);
      const me = owner.isPlayer() ? owner : null;
      const reach = g.rangeRadius > 0 ? g.rangeRadius : me === null ? 0 : type === UnitType.DefensePost ? config.defensePostRange() : 0;
      if (reach > 0) {
        rings.disc(Disc.Reach, x, z, reach, ...tone, 0.3);
        rings.ring(x, z, reach, 0.22, ...tone, 0.95, 0, 0, 2);
      }
      if (g.canUpgrade) labels.text(g.multiplier !== undefined && g.multiplier > 1 ? `+${g.multiplier}` : "+1", x, y + shape.height * size, z, 16, 21, 1, 0.82, 0.4, 1);
    }
    if (g.showCost && g.cost > 0) {
      const c: Tone = !g.canAfford ? [1, 0.36, 0.26] : g.canBuild || g.canUpgrade ? [1, 0.9, 0.62] : [0.72, 0.69, 0.63];
      labels.text(formatGold(g.cost), x, y, z, -Math.min(60, 22 + px * 3.4), 19, ...c, 1);
    }
  }

  private modelOf(type: UnitType, g: GhostPreviewData, fixed: number | null): BufferGeometry {
    const age = this.kit.env.context.ageOf(g.ownerID);
    if (type === UnitType.Warship) return unitModel("warship", age);
    if (type === UnitType.Wonder) return wonderModel(g.wonder ?? WONDERS[0].id);
    if (fixed !== null) for (const s of this.structures.sites.values()) if (s.state.pos === fixed) return s.geometry;
    return hasStructureModel(type) ? structureModel(type, age, 0, this.kit.env.context.stage(g.ownerID, type)) : unitModel("transport", age);
  }

  private model(geometry: BufferGeometry, x: number, y: number, z: number, size: number, owner: number): void {
    let s = this.models.get(geometry);
    if (s === undefined) {
      s = new Stream(bake(geometry), this.material, 4, 2);
      s.mesh.renderOrder = 34;
      this.models.set(geometry, s);
      this.group.add(s.mesh);
      s.begin();
    }
    const o = s.push();
    if (o < 0) return;
    const c = owner > 0 ? this.kit.env.context.colorOf(owner).fill : WHITE;
    s.data.set([x, y, z, 0, size, 0, 0, 1000, c.r, c.g, c.b, 1, 0, 0, 1, 0], o);
  }

  private threats(): void {
    const { env, fx } = this.kit;
    const { rings } = fx;
    for (const t of this.telegraphs) {
      if (!env.visible(t.x, 0, t.y, t.outerRadius + (t.line === undefined ? 0 : Math.hypot(t.line.bx - t.line.ax, t.line.by - t.line.ay)))) continue;
      const c = RELATION[t.relation] ?? RELATION[2];
      const px = env.pixelsAt(t.x, 0, t.y);
      const beat = 0.5 + 0.5 * Math.sin(env.time * 5);
      const x = t.x + 0.5;
      const z = t.y + 0.5;
      if (t.line !== undefined) {
        this.row(t.line, t.outerRadius, (tx, ty) => {
          const [cx, cz] = [tx + 0.5, ty + 0.5];
          rings.disc(Disc.Reach, cx, cz, t.outerRadius, ...c, 0.45 + beat * 0.3);
          rings.ring(cx, cz, t.outerRadius, 0.3, ...c, 0.95, 5, 4, 2);
        });
        continue;
      }
      rings.disc(Disc.Reach, x, z, t.innerRadius, ...c, 0.55 + beat * 0.3);
      rings.ring(x, z, t.innerRadius, 0.3, ...c, 0.95, 0, 0, 2.2);
      rings.ring(x, z, t.outerRadius, 0.3, ...c, 0.95, 7, 5, 2);
      rings.disc(Disc.Hatch, x, z, t.outerRadius, ...c, 0.22, 0, Math.max(2.5, 9 / px), t.innerRadius / t.outerRadius);
      // A ring that closes in, again and again.
      const k = (env.time * 0.7) % 1;
      rings.ring(x, z, t.outerRadius * (1 - k) + 0.5, 0.2, ...c, k * 0.8, 0, 0, 1.6);
    }
    for (const a of this.attacks) {
      const x = a.x + 0.5;
      const z = a.y + 0.5;
      const px = env.pixelsAt(x, 0, z);
      const r = Math.max(2, 13 / px);
      const k = (env.time * 0.9 + a.unitId * 0.37) % 1;
      rings.ring(x, z, r, 0.2, 1, 0.3, 0.16, 1, r * 1.05, 3, 2.2);
      rings.ring(x, z, r * (0.2 + k * 0.8), 0.15, 1, 0.45, 0.2, 1 - k, 0, 0, 1.6);
    }
  }

  /** Air defense coverage, while it matters to what the player is doing. */
  private shields(): void {
    const { env, fx } = this.kit;
    const wanted = this.structures.highlights(UnitType.SAMLauncher) || (this.ghost !== null && (STRIKES.has(this.ghost.ghostType) || this.ghost.ghostType === UnitType.SAMLauncher));
    if (!wanted) return;
    if (this.domesFrom !== this.structures.version || env.time - this.domesAt > 1) {
      this.domesFrom = this.structures.version;
      this.domesAt = env.time;
      this.map();
    }
    for (const d of this.domes) {
      if (!env.visible(d.x, 0, d.z, d.r)) continue;
      const c = RELATION[d.relation];
      for (let i = 0; i < d.arcs.length; i += 2) fx.rings.ring(d.x, d.z, d.r, 0.28, ...c, 0.9, 5, d.relation === 2 ? 3 : 0, 2, d.arcs[i], d.arcs[i + 1]);
    }
  }

  private map(): void {
    const { env } = this.kit;
    const { game, config } = env.context;
    const me = env.context.localPlayer();
    const { relationMatrix, relationSize } = game.frameData();
    this.domes = [];
    for (const s of this.structures.sites.values()) {
      if (s.type !== UnitType.SAMLauncher || s.building || s.fell !== Infinity || env.seenAt(s.x, s.z) < 0.1) continue;
      const friend = s.owner !== me && relationSize > 0 && relationMatrix[me * relationSize + s.owner] === 1;
      this.domes.push({ x: s.x, z: s.z, r: config.samRange(s.level), relation: s.owner === me ? 0 : friend ? 1 : 2, arcs: [] });
    }
    for (const d of this.domes) {
      // One outline around circles of the same side that overlap.
      const covered: [number, number][] = [];
      let inside = false;
      for (const o of this.domes) {
        if (o === d || o.relation !== d.relation) continue;
        const gap = Math.hypot(o.x - d.x, o.z - d.z);
        if (gap >= d.r + o.r || (gap < 0.01 && o.r <= d.r)) continue;
        if (gap + d.r <= o.r) {
          inside = true;
          break;
        }
        if (gap + o.r <= d.r) continue;
        const half = Math.acos(Math.max(-1, Math.min(1, (d.r * d.r + gap * gap - o.r * o.r) / (2 * d.r * gap))));
        const mid = (Math.atan2(o.z - d.z, o.x - d.x) + TAU) % TAU;
        const a = mid - half;
        const b = mid + half;
        if (a < 0) covered.push([a + TAU, TAU], [0, b]);
        else if (b > TAU) covered.push([a, TAU], [0, b - TAU]);
        else covered.push([a, b]);
      }
      if (inside) continue;
      covered.sort((p, q) => p[0] - q[0]);
      let at = 0;
      for (const [a, b] of covered) {
        if (a > at + 0.01) d.arcs.push(at, a);
        at = Math.max(at, b);
      }
      if (at < TAU - 0.01) d.arcs.push(at, TAU);
    }
  }

  dispose(): void {
    this.arc.dispose();
    this.material.dispose();
    for (const s of this.models.values()) s.dispose();
  }
}
