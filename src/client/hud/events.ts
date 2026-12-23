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

/** Opens the menu, or closes it when it is open. */
export class ToggleMenuEvent implements GameEvent {}
