import { html, nothing, type TemplateResult } from "lit";
import { customElement, state } from "lit/decorators.js";
import {
  CloseViewEvent,
  ReplaySpeedChangeEvent,
  TogglePauseIntentEvent,
} from "../InputHandler";
import { PauseGameIntentEvent } from "../Transport";
import { icon } from "../ui/Icon";
import { ReplaySpeedMultiplier } from "../utilities/ReplaySpeedMultiplier";
import { type MenuPage, ToggleMenuEvent } from "./events";
import { HudElement } from "./HudElement";
import { keyFor } from "./keys";
import { tip, tipCard } from "./Tooltip";
import "./Settings";

const SPEEDS: readonly (readonly [ReplaySpeedMultiplier, string])[] = [
  [ReplaySpeedMultiplier.slow, "½×"],
  [ReplaySpeedMultiplier.normal, "1×"],
  [ReplaySpeedMultiplier.fast, "2×"],
  [ReplaySpeedMultiplier.fastest, "Max"],
];

/** Pause and speed in solo games, the settings, and the way out. */
@customElement("ef-game-controls")
export class GameControls extends HudElement {
  @state() private speed = ReplaySpeedMultiplier.normal;
  /** Asked for; the simulation says so itself a turn later. */
  @state() private paused = false;

  protected start(): void {
    this.listen(ReplaySpeedChangeEvent, (e) => {
      this.speed = e.replaySpeedMultiplier;
    });
    this.listen(TogglePauseIntentEvent, () => this.togglePause());
  }

  private togglePause(): void {
    if (!this.context.transport.isLocal || this.game.inSpawnPhase()) return;
    this.paused = !this.paused;
    this.emit(new PauseGameIntentEvent(this.paused));
  }

  render() {
    const solo = this.context.transport.isLocal && !this.game.inSpawnPhase();
    const { settings } = this.context;
    const at = SPEEDS.findIndex(([s]) => s === this.speed);
    const pauseKey = keyFor(settings, "pauseGame");
    const slower = keyFor(settings, "gameSpeedDown");
    const faster = keyFor(settings, "gameSpeedUp");
    return html`
      ${
        solo
          ? html`<button
                class="btn ${this.paused ? "hud-paused" : "btn-quiet btn-icon"}"
                aria-label=${this.paused ? "Resume" : "Pause"}
                aria-pressed=${this.paused}
                ${tip(() =>
                  tipCard(this.paused ? "Resume" : "Pause", [], pauseKey),
                )}
                @click=${() => this.togglePause()}
              >
                ${icon(this.paused ? "play-button" : "pause-button", "size-4.5")}
                ${this.paused ? html`<span>Paused</span>` : nothing}
              </button>
              <button
                class="btn btn-quiet btn-icon"
                aria-label="Speed ${SPEEDS[at][1]}"
                ${tip(() => tipCard("Game speed", [], slower, faster))}
                @click=${() =>
                  this.emit(
                    new ReplaySpeedChangeEvent(
                      SPEEDS[(at + 1) % SPEEDS.length][0],
                    ),
                  )}
              >
                ${SPEEDS[at][1]}
              </button>`
          : nothing
      }
      ${this.opener("settings", "cog", "Settings")}
      ${this.opener("leave", "exit-door", "Leave the game")}
    `;
  }

  private opener(page: MenuPage, glyph: string, label: string): TemplateResult {
    return html`<button
      class="btn btn-quiet btn-icon"
      aria-label=${label}
      data-tip=${label}
      @click=${() => this.emit(new ToggleMenuEvent(page))}
    >
      ${icon(glyph, "size-5")}
    </button>`;
  }
}

/** The settings, or the question before leaving. */
@customElement("ef-game-menu")
export class GameMenu extends HudElement {
  @state() private page: MenuPage | null = null;

  protected start(): void {
    this.listen(ToggleMenuEvent, ({ page }) => {
      const opens = this.page !== page;
      this.emit(new CloseViewEvent());
      if (opens) this.page = page;
    });
    this.listen(CloseViewEvent, () => (this.page = null));
  }

  // Nothing in it depends on the game.
  tick(): void {}

  render() {
    const { page } = this;
    if (page === null) return nothing;
    const settings = page === "settings";
    const title = settings ? "Settings" : "Leave the game?";
    return html`<div
      class="hud-modal hud-modal-dim"
      @click=${(e: Event) => {
        if (e.target === e.currentTarget) this.page = null;
      }}
    >
      <section
        class="panel animate-rise flex max-h-full max-w-full flex-col p-5 ${
          settings ? "w-[34rem]" : "w-80"
        }"
        role="dialog"
        aria-modal="true"
        aria-label=${title}
      >
        <header class="mb-3 flex flex-none items-center gap-2">
          <h2 class="panel-title flex-1 !text-2xl">${title}</h2>
          <button
            class="btn btn-quiet btn-icon -mr-2"
            aria-label="Close"
            @click=${() => (this.page = null)}
          >
            ${icon("cancel", "size-4")}
          </button>
        </header>
        ${
          settings
            ? html`<ef-settings
                class="scroll-thin block max-h-[36rem] min-h-0 overflow-y-auto pr-1"
              ></ef-settings>`
            : this.leave()
        }
      </section>
    </div>`;
  }

  private leave(): TemplateResult {
    return html`<p class="mb-4 text-paper-dim">
        ${
          this.context.transport.isLocal
            ? "This game ends here. It isn't saved."
            : "Your civilization plays on without you. You can come back with the same link."
        }
      </p>
      <div class="flex justify-end gap-2">
        <button class="btn" @click=${() => (this.page = null)}>Stay</button>
        <button class="btn btn-bad" @click=${() => this.context.exit()}>
          Leave
        </button>
      </div>`;
  }
}
