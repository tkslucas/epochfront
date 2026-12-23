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
import { ToggleMenuEvent } from "./events";
import { HudElement } from "./HudElement";
import { keyFor } from "./keys";
import { tip, tipCard } from "./Tooltip";
import "./HowToPlay";
import "./Settings";

const SPEEDS: readonly (readonly [ReplaySpeedMultiplier, string])[] = [
  [ReplaySpeedMultiplier.slow, "½×"],
  [ReplaySpeedMultiplier.normal, "1×"],
  [ReplaySpeedMultiplier.fast, "2×"],
  [ReplaySpeedMultiplier.fastest, "Max"],
];

/** Pause and speed in solo games, and the way into the menu. */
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
      <button
        class="btn btn-quiet btn-icon"
        aria-label="Menu"
        data-tip="Menu"
        @click=${() => this.emit(new ToggleMenuEvent())}
      >
        ${icon("cog", "size-5")}
      </button>
    `;
  }
}

type Page = "menu" | "settings" | "help" | "leave";

/** Settings, the rules, and the way out. */
@customElement("ef-game-menu")
export class GameMenu extends HudElement {
  @state() private page: Page | null = null;

  protected start(): void {
    this.listen(ToggleMenuEvent, () => {
      const opens = this.page === null;
      this.emit(new CloseViewEvent());
      if (opens) this.page = "menu";
    });
    this.listen(CloseViewEvent, () => (this.page = null));
  }

  // Nothing in it depends on the game.
  tick(): void {}

  render() {
    const { page } = this;
    if (page === null) return nothing;
    const titles: Record<Page, string> = {
      menu: "Menu",
      settings: "Settings",
      help: "How to play",
      leave: "Leave the game?",
    };
    const wide =
      page === "help"
        ? "w-[44rem]"
        : page === "settings"
          ? "w-[34rem]"
          : "w-80";
    return html`<div
      class="hud-modal hud-modal-dim"
      @click=${(e: Event) => {
        if (e.target === e.currentTarget) this.page = null;
      }}
    >
      <section
        class="panel animate-rise flex max-h-full max-w-full flex-col p-5 ${wide}"
        role="dialog"
        aria-modal="true"
        aria-label=${titles[page]}
      >
        <header class="mb-3 flex flex-none items-center gap-2">
          ${
            page === "settings" || page === "help"
              ? html`<button
                  class="btn btn-quiet btn-icon -ml-2"
                  aria-label="Back"
                  @click=${() => (this.page = "menu")}
                >
                  ${icon("plain-arrow", "size-5 rotate-90")}
                </button>`
              : nothing
          }
          <h2 class="panel-title flex-1 !text-2xl">${titles[page]}</h2>
          <button
            class="btn btn-quiet btn-icon -mr-2"
            aria-label="Close"
            @click=${() => (this.page = null)}
          >
            ${icon("cancel", "size-4")}
          </button>
        </header>
        ${this.body(page)}
      </section>
    </div>`;
  }

  private body(page: Page): TemplateResult {
    const to = (next: Page, glyph: string, label: string) =>
      html`<button
        class="btn !justify-start !min-h-11"
        @click=${() => (this.page = next)}
      >
        ${icon(glyph, "size-5 text-paper-dim")}${label}
      </button>`;
    switch (page) {
      case "menu":
        return html`<div class="grid gap-2">
          ${to("settings", "cog", "Settings")}
          ${to("help", "tied-scroll", "How to play")}
          ${to("leave", "exit-door", "Leave the game")}
        </div>`;
      case "settings":
        return html`<ef-settings
          class="block h-[34rem] min-h-0 shrink"
        ></ef-settings>`;
      case "help":
        return html`<ef-how-to-play
          class="scroll-thin block min-h-0 overflow-y-auto"
        ></ef-how-to-play>`;
      case "leave":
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
}
