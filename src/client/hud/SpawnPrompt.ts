import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { Cell } from "@openfront/engine-api/game/GameTypes";
import { html, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { SendSpawnIntentEvent } from "../Transport";
import { icon } from "../ui/Icon";
import { wait } from "./format";
import { HudElement } from "./HudElement";

/** Starts closer than this to someone already settled aren't offered. */
const TAKEN_TILES = 45;

/** The first decision of the game: where to settle. */
@customElement("ef-spawn-prompt")
export class SpawnPrompt extends HudElement {
  @state() private free: TileRef[] = [];
  private frame = 0;

  protected start(): void {
    const follow = () => {
      if (!this.game.inSpawnPhase()) {
        this.requestUpdate();
        return;
      }
      this.pin();
      this.frame = requestAnimationFrame(follow);
    };
    this.frame = requestAnimationFrame(follow);
    this.keep(() => cancelAnimationFrame(this.frame));
  }

  tick(): void {
    if (!this.game.inSpawnPhase()) {
      this.hidden = true;
      return;
    }
    const { game } = this;
    const settled = game
      .playerViews()
      .filter((p) => p.hasSpawned() && p.nameLocation() !== undefined);
    this.free = game.epoch.starts.filter((t) =>
      settled.every((p) => {
        const { x, y } = p.nameLocation()!;
        return Math.hypot(game.x(t) - x, game.y(t) - y) > TAKEN_TILES;
      }),
    );
    super.tick();
  }

  /** Keeps the pins on their places while the camera moves. */
  private pin(): void {
    const { transform } = this.context.stage;
    for (const el of this.querySelectorAll<HTMLElement>(".hud-pin")) {
      const tile = Number(el.dataset.tile);
      const { x, y } = transform.worldToScreenCoordinates(
        new Cell(this.game.x(tile) + 0.5, this.game.y(tile) + 0.5),
      );
      el.style.transform = `translate(${x}px,${y}px)`;
    }
  }

  updated(): void {
    this.pin();
  }

  render() {
    const { game, me } = this;
    if (!game.inSpawnPhase()) return nothing;
    const settled = me?.hasSpawned() === true;
    const left = (game.config().numSpawnPhaseTurns() - game.ticks()) / 10;
    // A solo game begins the moment you choose.
    const counts = !this.context.transport.isLocal;
    return html`<div class="hud-pins">
        ${repeat(
          this.free,
          (t) => t,
          (t) =>
            html`<button
              class="hud-pin"
              data-tile=${t}
              aria-label="Start here"
              @click=${() => this.emit(new SendSpawnIntentEvent(t))}
            >
              ${icon("position-marker", "size-10")}
              <span>Start here</span>
            </button>`,
        )}
      </div>
      <div class="hud-prompt panel animate-rise" role="status">
        <div class="font-title text-2xl leading-tight">
          ${
            settled
              ? "Your people settle here"
              : "Choose where to found your people"
          }
        </div>
        ${
          counts
            ? html`<div class="mt-1 text-paper-dim">
                ${settled ? "You can still move. " : ""}The world begins in
                <b class="text-paper">${wait(left)}</b>
              </div>`
            : nothing
        }
      </div>`;
  }
}
