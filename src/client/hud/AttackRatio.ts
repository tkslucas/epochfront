import { renderTroops } from "@openfront/engine-lib/Format";
import { html, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import { AttackRatioEvent } from "../InputHandler";
import { icon } from "../ui/Icon";
import { HudElement } from "./HudElement";
import { keyFor } from "./keys";
import { tip, tipCard } from "./Tooltip";

const QUICK = [10, 25, 50, 100];

/** How much of the army an attack sends. */
@customElement("ef-attack-ratio")
export class AttackRatio extends HudElement {
  @state() private percent = 25;

  protected start(): void {
    this.percent = Math.round(this.context.uiState.attackRatio * 100);
    this.listen(AttackRatioEvent, (e) => {
      // From 1% a step up lands on the round numbers.
      const from = this.percent === 1 && e.attackRatio > 0 ? 0 : this.percent;
      this.set(from + e.attackRatio);
    });
  }

  private set(percent: number): void {
    this.percent = Math.max(1, Math.min(100, Math.round(percent)));
    this.context.uiState.attackRatio = this.percent / 100;
    this.context.settings.setAttackRatio(this.percent / 100);
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (e.deltaY !== 0) this.set(this.percent - Math.sign(e.deltaY) * 5);
  };

  render() {
    const { me } = this;
    if (me === null) return nothing;
    const { settings } = this.context;
    const down = keyFor(settings, "attackRatioDown");
    const up = keyFor(settings, "attackRatioUp");
    return html`<div class="hud-ratio" @wheel=${this.onWheel}>
      <span
        class="flex w-24 flex-none items-baseline gap-1.5"
        ${tip(() =>
          tipCard(
            "Troops each attack sends",
            [down === "" ? "" : "Or hold shift and scroll on the map"],
            down,
            up,
          ),
        )}
      >
        ${icon("crossed-swords", "size-4 self-center text-troops")}
        <b class="text-[1.05rem]"
          >${renderTroops((me.troops() * this.percent) / 100)}</b
        >
      </span>
      <input
        class="range min-w-0 flex-1"
        type="range"
        min="1"
        max="100"
        .value=${String(this.percent)}
        style="--fill:${this.percent}%"
        aria-label="Troops each attack sends"
        aria-valuetext="${this.percent}%, ${renderTroops(
          (me.troops() * this.percent) / 100,
        )} troops"
        @input=${(e: Event) =>
          this.set(Number((e.target as HTMLInputElement).value))}
        @change=${(e: Event) => (e.target as HTMLInputElement).blur()}
      />
      <span class="w-10 flex-none text-right font-bold">${this.percent}%</span>
      <span class="hud-quick segmented flex-none">
        ${QUICK.map(
          (q) =>
            html`<button
              class=${q === this.percent ? "on" : ""}
              aria-label="Send ${q}%"
              aria-pressed=${q === this.percent}
              @click=${() => this.set(q)}
            >
              ${q}
            </button>`,
        )}
      </span>
    </div>`;
  }
}
