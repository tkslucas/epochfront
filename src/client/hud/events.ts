import type { TileRef } from "@openfront/engine-api/game/GameMap";
import type { GameEvent } from "@openfront/shared/EventBus";
import type { PlayerView } from "../view";

/** Opens the diplomacy panel on a player. */
export class OpenDiplomacyEvent implements GameEvent {
  constructor(
    public readonly player: PlayerView,
    /** Straight to giving gold or troops. */
    public readonly give = false,
  ) {}
}

/** Opens the emoji picker for a player, or for everyone when it is you. */
export class PickEmojiEvent implements GameEvent {
  constructor(public readonly player: PlayerView) {}
}

export type MenuPage = "settings" | "leave";

/** Opens a page over the game, or closes it when it is the one open. */
export class ToggleMenuEvent implements GameEvent {
  constructor(public readonly page: MenuPage) {}
}

/** News of others, for the feed. */
export class AsideEvent implements GameEvent {
  constructor(
    public readonly icon: string,
    public readonly text: string,
    public readonly tile: TileRef,
  ) {}
}
