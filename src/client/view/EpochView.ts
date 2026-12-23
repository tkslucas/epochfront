import {
  resourceDef,
  type ResourceId,
} from "@openfront/engine-api/epoch/Resources";
import type {
  EpochPrivate,
  EpochPublic,
  Feature,
  Moment,
  Scout,
  VictoryKind,
} from "@openfront/engine-api/epoch/State";
import type { TechId } from "@openfront/engine-api/epoch/Techs";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import type { Tick } from "@openfront/engine-api/game/GameTypes";
import type { EpochGameUpdate } from "@openfront/engine-api/game/GameUpdates";
import { suppliesLeft } from "@openfront/engine-lib/epoch/Scouts";

export type TimedMoment = Moment & { tick: Tick };

/** The client's copy of ages, research, map features and moments. */
export class EpochView {
  /** By smallID. */
  readonly players = new Map<number, EpochPublic>();
  readonly features = new Map<number, Feature>();
  starts: readonly TileRef[] = [];
  /** Everyone's scouts who are out. */
  readonly scouts = new Map<number, Scout>();
  /** Our scouts sent elsewhere, and when, until their new way is known. */
  readonly redirected = new Map<number, Tick>();
  /** Forts a spy knocked out, and until when. */
  readonly forts = new Map<number, Tick>();
  /** Buildings no spy can visit, and until when. */
  readonly guarded = new Map<number, Tick>();
  /** The player is choosing where a spy goes. */
  aimingSpy = false;
  /** Everything told so far, oldest first. */
  readonly chronicle: TimedMoment[] = [];
  /** What this tick brought. */
  moments: TimedMoment[] = [];
  changedFeatures: Feature[] = [];
  victory: { player: number; how: VictoryKind } | null = null;
  /** The local player's research and stores. */
  own: EpochPrivate | null = null;
  private known = new Set<TechId>();

  update(
    updates: readonly EpochGameUpdate[],
    mySmallID: number | null,
    now: Tick,
  ): void {
    this.moments = [];
    this.changedFeatures = [];
    for (const u of updates) {
      if (u.starts !== undefined) this.starts = u.starts;
      if (u.victory !== undefined) this.victory = u.victory;
      for (const p of u.players ?? []) this.players.set(p.player, p);
      for (const f of u.features ?? []) {
        this.features.set(f.id, f);
        this.changedFeatures.push(f);
      }
      for (const s of u.scouts ?? []) this.scouts.set(s.id, s);
      for (const [unit, until] of u.forts ?? []) this.forts.set(unit, until);
      for (const [unit, until] of u.guarded ?? []) {
        this.guarded.set(unit, until);
      }
      for (const own of u.own ?? []) {
        if (own.player !== mySmallID) continue;
        this.own = own;
        this.known = new Set(own.known);
      }
      this.moments.push(...(u.moments ?? []));
    }
    for (const s of this.scouts.values()) {
      if (suppliesLeft(s, now) <= 0) this.scouts.delete(s.id);
    }
    for (const list of [this.forts, this.guarded]) {
      for (const [unit, until] of list) if (until <= now) list.delete(unit);
    }
    this.chronicle.push(...this.moments);
  }

  /** Who everyone is, needed before their views are made. */
  meet(updates: readonly EpochGameUpdate[]): void {
    for (const u of updates) {
      for (const p of u.players ?? []) this.players.set(p.player, p);
    }
  }

  knows(tech: TechId): boolean {
    return this.known.has(tech);
  }

  /** Strategic resources stay unseen until their tech is known. */
  shows(feature: Feature): boolean {
    if (feature.gone) return false;
    if (feature.kind !== "resource") return true;
    const { revealedBy } = resourceDef(feature.what as ResourceId);
    return revealedBy === undefined || this.knows(revealedBy as TechId);
  }
}
