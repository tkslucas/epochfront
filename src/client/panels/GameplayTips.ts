import { html, nothing } from "lit";
import { customElement } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import type { Recorder } from "./chronicle/Recorder";
import { type Hint, HINTS } from "./hints";
import { PanelElement } from "./PanelElement";
import type { PanelHub } from "./PanelHub";

const CHECK_MS = 1000;
/** Shown at least this long, and at most this long. */
const LEAST_MS = 5000;
const MOST_MS = 15_000;
const REST_MS = 9000;

/** A word of advice in a first game, each one said once. */
@customElement("ef-gameplay-tips")
export class GameplayTips extends PanelElement {
  recorder: Recorder | null = null;
  private said: { id: string; hint: Hint; at: number } | null = null;
  private quietUntil = 0;
  private checkedAt = -Infinity;

  private check(hub: PanelHub): void {
    const now = performance.now();
    if (now - this.checkedAt < CHECK_MS || this.recorder === null) return;
    this.checkedAt = now;
    const { settings, game } = hub.context;
    const out = hub.me?.isAlive() === false && !game.inSpawnPhase();
    if (!settings.gameplayTips() || game.gameOver() || out) {
      this.said = null;
      return;
    }
    if (this.said !== null) {
      const { id, at } = this.said;
      const still = HINTS.find((h) => h.id === id)?.when(hub, this.recorder);
      const past = now - at;
      if ((still === null && past > LEAST_MS) || past > MOST_MS) this.hush();
      return;
    }
    if (now < this.quietUntil || hub.open !== null) return;
    if (game.isCatchingUp() || game.inSpawnPhase()) return;
    for (const rule of HINTS) {
      if (settings.seen(`hint.${rule.id}`)) continue;
      const hint = rule.when(hub, this.recorder);
      if (hint === null) continue;
      settings.setSeen(`hint.${rule.id}`);
      this.said = { id: rule.id, hint, at: now };
      return;
    }
  }

  private hush(): void {
    this.said = null;
    this.quietUntil = performance.now() + REST_MS;
    this.requestUpdate();
  }

  render() {
    const hub = this.hub;
    if (hub === null) return nothing;
    this.check(hub);
    if (this.said === null || hub.open !== null) return nothing;
    const { hint } = this.said;
    const act =
      hint.open !== undefined
        ? () => hub.show(hint.open!)
        : hint.look !== undefined
          ? () => hub.look(hint.look!)
          : null;
    return html`<aside
      class="ef-gameplay-tips"
      role="status"
      aria-label="Gameplay tip"
    >
      <span class="ef-gameplay-tips-owl">${icon("barn-owl", "size-7")}</span>
      <p class="min-w-0 flex-1">${hint.text}</p>
      ${
        act === null
          ? nothing
          : html`<button
              class="ef-gameplay-tips-do"
              @click=${() => {
                act();
                this.hush();
              }}
            >
              ${hint.open === undefined ? "Show" : "Open"}
            </button>`
      }
      <button
        class="ef-gameplay-tips-no"
        aria-label="Dismiss"
        @click=${() => this.hush()}
      >
        ${icon("cancel", "size-4")}
      </button>
    </aside>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-gameplay-tips": GameplayTips;
  }
}
