import {
  EDICTS,
  GOLDEN_AGE_TICKS,
} from "@openfront/engine-api/epoch/GoldenAges";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import { html, nothing, type PropertyValues } from "lit";
import { customElement } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import { closeButton } from "./bits";
import { PanelElement } from "./PanelElement";
import { clock } from "./research";

/** The three golden ages, one of them to call now. */
@customElement("ef-edicts")
export class Edicts extends PanelElement {
  private shown = false;

  render() {
    const hub = this.hub;
    const own = hub?.own;
    if (hub === null || own === null || own === undefined) return nothing;
    if (hub.open !== "edicts") return nothing;
    const running = (hub.mine?.edict ?? null) !== null;
    const seconds =
      Math.floor(GOLDEN_AGE_TICKS * (1 + (hub.me?.mod("golden") ?? 0))) / 10;
    const can = own.goldenAges > 0 && !running;
    return html`<section
      class="ef-window ef-edicts panel"
      role="dialog"
      aria-label="Golden age"
      tabindex="-1"
    >
      <header class="flex items-center gap-3 px-4 py-2.5">
        <span class="text-gold">${icon("sun-radiations", "size-6")}</span>
        <h2 class="panel-title">Call a golden age</h2>
        <span class="flex-1 text-paper-dim"
          >${
            running
              ? "One is already running"
              : own.goldenAges === 0
                ? "Each new age brings one"
                : `${clock(seconds)} long${
                    own.goldenAges > 1 ? `, ${own.goldenAges} waiting` : ""
                  }`
          }</span
        >
        ${closeButton(() => hub.close())}
      </header>
      <div class="hairline"></div>
      <div class="ef-edict-list scroll-thin">
        ${EDICTS.map(
          (e) =>
            html`<button
              class="ef-edict"
              style="--c:${e.color}"
              ?disabled=${!can}
              @click=${() => {
                hub.callEdict(e.id);
                hub.close();
              }}
            >
              <span class="ef-edict-seal">${icon(e.icon, "size-9")}</span>
              <span class="min-w-0">
                <b class="block font-title text-xl leading-7 font-normal"
                  >${e.name}</b
                >
                ${describeMods(e.mods).map(
                  (m) => html`<span class="block leading-snug">${m}</span>`,
                )}
              </span>
            </button>`,
        )}
      </div>
    </section>`;
  }

  protected updated(changed: PropertyValues): void {
    super.updated(changed);
    const root = this.querySelector<HTMLElement>(".ef-window");
    if (root !== null && !this.shown) root.focus({ preventScroll: true });
    this.shown = root !== null;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-edicts": Edicts;
  }
}
