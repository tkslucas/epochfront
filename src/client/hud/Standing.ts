import { strain } from "@openfront/engine-lib/epoch/Rules";
import { html, nothing } from "lit";
import { customElement } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import { clock, landShare, share } from "./format";
import { HudElement } from "./HudElement";
import { tip, tipCard, tipRow } from "./Tooltip";

/** How much land is yours of what your age can hold, and the time. */
@customElement("ef-standing")
export class Standing extends HudElement {
  render() {
    const { me, game } = this;
    if (me === null || game.inSpawnPhase()) return nothing;
    const seconds = game.elapsedGameSeconds();
    const land = landShare(game, me);
    const goal = game.config().percentageTilesOwnedToWin(seconds);
    const limit = me.epoch()?.reach ?? Infinity;
    const world = game.numLandTiles();
    // In the last age nothing is out of reach.
    const bounded = limit < world && me.isAlive();
    const full = me.numTilesOwned() / limit;
    const tone = full > 1 ? "text-bad" : full > 0.85 ? "text-warn" : "";
    const left = Math.round(strain(me.numTilesOwned(), limit) * 100);
    const shown = share(land);
    const most = share(limit / world);
    return html`<div class="hud-standing">
      <button
        class="hud-figure"
        aria-label=${bounded ? `Land ${shown} of ${most}` : `Land ${shown}`}
        ${tip(
          () =>
            tipCard("Land", [
              tipRow("Yours", shown),
              bounded ? tipRow("Your reach", most) : nothing,
              tipRow("To win", `${goal}%`),
              full > 1 ? tipRow("Your attacks' strength", `${left}%`) : nothing,
              bounded
                ? html`<span class="mt-1.5 block text-paper"
                    >Past your reach, your attacks weaken. Reach a new age to
                    hold more.</span
                  >`
                : nothing,
            ]),
          { tap: true },
        )}
      >
        ${icon("flying-flag", `size-4 ${tone || "text-paper-dim"}`)}
        <span class="hud-value ${tone}"
          >${shown}${
            bounded
              ? html`<span class="hud-max text-sm font-medium text-paper-dim">
                  of ${most}</span
                >`
              : nothing
          }</span
        >
      </button>
      <span class="hud-clock hud-value" role="timer" aria-label="Time played"
        >${clock(seconds)}</span
      >
    </div>`;
  }
}
