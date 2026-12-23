import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { html, nothing, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { GameView, PlayerView } from "../view";

export interface Army {
  home: number;
  /** On the attack or at sea: what is left of them comes back. */
  away: number;
  max: number;
}

export function armyOf(game: GameView, p: PlayerView): Army {
  const sum = (list: readonly { troops: number }[]) =>
    list.reduce((total, { troops }) => total + troops, 0);
  const boats = p
    .units(UnitType.TransportShip)
    .map((u) => ({ troops: u.troops() }));
  return {
    home: p.troops(),
    away: sum(p.outgoingAttacks()) + sum(boats),
    max: Math.max(1, game.config().maxTroops(p)),
  };
}

/** Troops at home, then those away, of the most their land can hold. */
export function armyBar({ home, away, max }: Army): TemplateResult {
  const full = Math.min(1, home / max);
  const out = Math.min(1 - full, away / max);
  const wide = (part: number) =>
    styleMap({ width: `${(part * 100).toFixed(1)}%` });
  return html`<i style=${wide(full)}></i>${
      away > 0 ? html`<i class="hud-away" style=${wide(out)}></i>` : nothing
    }`;
}
