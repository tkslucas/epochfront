import type { TechId } from "@openfront/engine-api/epoch/Techs";
import {
  WONDER_IDS,
  type WonderDef,
  type WonderGround,
  type WonderId,
  WONDERS,
} from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { wonderPrice, wonderTicks } from "@openfront/engine-lib/epoch/Rules";
import type { GameView } from "../view";

export const GROUND_NAMES: Record<WonderGround, string> = {
  plains: "On plains",
  hills: "On hills or mountains",
  coast: "By the coast",
  any: "On any land",
};

export interface WonderSite {
  /** smallID of who is building it. */
  player: number;
  tile: TileRef;
  /** 0 to 1. */
  progress: number;
  secondsLeft: number;
}

export interface WonderState {
  def: WonderDef & { id: WonderId };
  status: "mine" | "taken" | "building" | "open" | "locked";
  /** Who holds it, by smallID. */
  owner: number | null;
  sites: WonderSite[];
  price: number;
  seconds: number;
}

/** Every wonder in the world: whose, being built by whom, or open. */
export function wonderStates(game: GameView): WonderState[] {
  const me = game.myPlayer();
  const mine = me?.smallID() ?? 0;
  const owners = new Map<WonderId, number>();
  for (const p of game.epoch.players.values()) {
    for (const id of p.wonders) owners.set(id, p.player);
  }
  const sites = new Map<WonderId, WonderSite[]>();
  for (const unit of game.units(UnitType.Wonder)) {
    const id = WONDER_IDS[unit.variant() ?? -1];
    if (id === undefined || !unit.isUnderConstruction()) continue;
    const ticks = game.unitStates().get(unit.id())?.buildTicks ?? 0;
    const done = game.ticks() - unit.createdAt();
    const site: WonderSite = {
      player: unit.owner().smallID(),
      tile: unit.tile(),
      progress: ticks > 0 ? Math.min(1, Math.max(0, done / ticks)) : 0,
      secondsLeft: Math.max(0, (ticks - done) / 10),
    };
    sites.set(id, [...(sites.get(id) ?? []), site]);
  }
  return WONDERS.map((def) => {
    const owner = owners.get(def.id) ?? null;
    const building = sites.get(def.id) ?? [];
    return {
      def,
      owner,
      sites: building,
      status:
        owner !== null
          ? owner === mine
            ? "mine"
            : "taken"
          : building.some((s) => s.player === mine)
            ? "building"
            : game.epoch.knows(def.tech as TechId)
              ? "open"
              : "locked",
      price: me === null ? 0 : wonderPrice(me, def.id),
      seconds: me === null ? 0 : wonderTicks(me, def.id) / 10,
    };
  });
}
