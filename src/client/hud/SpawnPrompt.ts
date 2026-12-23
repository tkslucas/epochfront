import { html, nothing } from "lit";
import { customElement } from "lit/decorators.js";
import { Platform } from "../Platform";
import { wait } from "./format";
import { HudElement } from "./HudElement";

/** The first decision of the game: where to settle. */
@customElement("ef-spawn-prompt")
export class SpawnPrompt extends HudElement {
  render() {
    const { game, me } = this;
    if (!game.inSpawnPhase()) return nothing;
    const settled = me?.hasSpawned() === true;
    const random = game.config().isRandomSpawn();
    const left = (game.config().numSpawnPhaseTurns() - game.ticks()) / 10;
    // A solo game begins the moment you choose.
    const counts = !this.context.transport.isLocal;
    const title = settled
      ? "Your people settle here"
      : random
        ? "The world picks where you begin"
        : `${Platform.isTouch ? "Tap" : "Click"} the land where you want to begin`;
    return html`<div class="hud-prompt panel animate-rise" role="status">
      <div class="font-title text-2xl leading-tight">${title}</div>
      ${
        counts
          ? html`<div class="mt-1 text-paper-dim">
              ${settled && !random ? "You can still move. " : ""}The world
              begins in <b class="text-paper">${wait(left)}</b>
            </div>`
          : nothing
      }
    </div>`;
  }
}
