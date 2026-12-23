import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { caravanGold, tradeShare } from "@openfront/engine-lib/epoch/Rules";
import { renderNumber } from "@openfront/engine-lib/Format";
import type { GameView, PlayerView } from "../view";

export interface Gain {
  amount: string;
  label: string;
}

/** Ships sail around the land: this much longer than the straight way. */
const DETOUR = 1.25;

/** What one journey pays now: trade is worth less the more of it there is. */
const share = (game: GameView, me: PlayerView): number =>
  me.isMe() ? tradeShare(game.epoch.own?.tradeRate ?? 0, me.age()) : 1;

/** What a ship from here would bring on average, picking harbors as ships do.
 * Null: no harbor to trade with among those seen. */
export function shipGold(
  game: GameView,
  me: PlayerView,
  from: TileRef,
  seen: (x: number, y: number) => number,
): number | null {
  const config = game.config();
  const ports = game
    .playerViews()
    .filter((p) => p !== me && p.isAlive() && !me.hasEmbargo(p))
    .flatMap((p) => p.units(UnitType.Port))
    .filter((u) => !u.isUnderConstruction())
    .filter((u) => seen(game.x(u.tile()), game.y(u.tile())) >= 0.5)
    .map((port) => ({ port, far: game.manhattanDist(from, port.tile()) }))
    .sort((a, b) => a.far - b.far);
  const near = config.proximityBonusPortsNb(ports.length);
  let gold = 0;
  let total = 0;
  ports.forEach(({ port, far }, i) => {
    const close = far < config.tradeShipShortRangeDebuff();
    const friend = me.isFriendly(port.owner());
    const times = close ? 1 : 1 + Number(i < near) + Number(friend);
    const weight = port.level() * times;
    gold += weight * Number(config.tradeShipGold(far * DETOUR, me));
    total += weight;
  });
  return total === 0 ? null : (gold / total) * share(game, me);
}

/** What one ship, caravan or train brings, for harbors and commerce. */
export function tradeGains(
  game: GameView,
  me: PlayerView,
  type: UnitType,
  from: TileRef | null,
  seen: (x: number, y: number) => number,
): Gain[] {
  if (type === UnitType.Port) {
    if (from === null) return [];
    const gold = shipGold(game, me, from, seen);
    return gold === null
      ? [{ amount: "", label: "You know of no harbor to trade with yet" }]
      : [{ amount: `~${renderNumber(gold)}`, label: "gold per trade ship" }];
  }
  if (type !== UnitType.Factory) return [];
  const rails = me.epoch()?.turns.includes("industrialization") ?? true;
  const what = rails ? "train" : "caravan";
  const stop = (whose: "self" | "other" | "ally"): string => {
    const full = game.config().trainGold(whose, 0, me);
    const gold = Number(rails ? full : caravanGold(full));
    return renderNumber(gold * share(game, me));
  };
  return [
    { amount: stop("self"), label: `gold per ${what} stop at home` },
    { amount: stop("other"), label: "abroad" },
    { amount: stop("ally"), label: "in allied land" },
  ];
}
