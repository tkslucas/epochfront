import { AGES } from "@openfront/engine-api/epoch/Ages";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import { pathDef } from "@openfront/engine-api/epoch/Paths";
import {
  HERITAGE_SECONDS,
  HERITAGE_WONDERS,
} from "@openfront/engine-api/epoch/Structures";
import { techDef, type TechId } from "@openfront/engine-api/epoch/Techs";
import { wonderDef, type WonderId } from "@openfront/engine-api/epoch/Wonders";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { renderNumber } from "@openfront/engine-lib/Format";
import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { customElement } from "lit/decorators.js";
import { ageTitle } from "../ui/ageTitle";
import { icon } from "../ui/Icon";
import { closeButton, colorOf, landOf } from "./bits";
import { PanelElement } from "./PanelElement";
import type { PanelHub } from "./PanelHub";
import { clock } from "./research";
import { GROUND_NAMES, type WonderState, wonderStates } from "./wonderStates";

/** Every wonder in the world, by age. */
@customElement("ef-wonders")
export class Wonders extends PanelElement {
  private shown = false;

  render() {
    const hub = this.hub;
    if (hub === null || hub.own === null || hub.open !== "wonders") {
      return nothing;
    }
    const states = wonderStates(hub.context.game);
    const busy = states.some((s) => s.status === "building");
    return html`<section
      class="ef-window ef-wonders panel"
      role="dialog"
      aria-label="Wonders"
      tabindex="-1"
    >
      <header class="flex items-center gap-4 px-4 py-2.5">
        <h2 class="panel-title">Wonders</h2>
        ${this.heritage(hub)}
        <span class="ml-auto">${closeButton(() => hub.close())}</span>
      </header>
      <div class="hairline"></div>
      <div class="ef-window-scroll scroll-thin px-4 pb-4">
        ${AGES.map(
          (age, i) =>
            html`<div
              class="ef-wonder-age"
              data-age=${i}
              style="opacity:${i > hub.age + 1 ? 0.7 : 1}"
            >
              <h3>${icon(age.icon, "size-6")}${ageTitle(i)}</h3>
              <div class="ef-wonder-row">
                ${states
                  .filter((s) => s.def.age === i)
                  .map((s) => this.card(hub, s, busy))}
              </div>
            </div>`,
        )}
      </div>
    </section>`;
  }

  /** Six sockets: hold them all for three minutes and the game is won. */
  private heritage(hub: PanelHub): TemplateResult {
    const held = hub.mine?.wonders ?? [];
    const at = hub.own!.heritageAt;
    return html`<div
      class="flex min-w-0 flex-1 items-center gap-3"
      title="Heritage victory"
    >
      <span class="flex flex-none gap-1">
        ${Array.from({ length: HERITAGE_WONDERS }, (_, i) => {
          const id = held[i];
          return html`<span
            class="ef-socket ${id === undefined ? "" : "ef-socket-full"}"
            title=${id === undefined ? "" : wonderDef(id).name}
            >${
              id === undefined ? nothing : icon(wonderDef(id).icon, "size-4.5")
            }</span
          >`;
        })}
      </span>
      <span class="hidden truncate text-paper-dim md:block"
        >${
          at === null
            ? `Hold ${HERITAGE_WONDERS} for ${HERITAGE_SECONDS / 60} minutes and you win`
            : html`<b class="text-gold"
                >You win in ${clock((at - hub.context.game.ticks()) / 10)}</b
              >`
        }</span
      >
    </div>`;
  }

  private card(hub: PanelHub, s: WonderState, busy: boolean): TemplateResult {
    const { def } = s;
    const gold = Number(hub.me?.gold() ?? 0n);
    const missing = s.price - gold;
    const can = s.status === "open" && !busy && missing <= 0;
    return html`<article
      class="ef-wonder ef-wonder-${s.status}"
      style="--c:${pathDef(def.path).color}"
    >
      <span class="ef-wonder-seal">${icon(def.icon, "size-9")}</span>
      <div class="min-w-0 flex-1">
        <div class="flex items-baseline justify-between gap-2">
          <h4 class="truncate font-title text-lg leading-6">${def.name}</h4>
        </div>
        <p class="leading-snug">
          ${[def.effect, ...describeMods(def.mods)].filter(Boolean).join(", ")}
        </p>
        ${this.standing(hub, s, busy, can, missing)}
      </div>
    </article>`;
  }

  private standing(
    hub: PanelHub,
    s: WonderState,
    busy: boolean,
    can: boolean,
    missing: number,
  ): TemplateResult {
    const { def } = s;
    const mine = hub.me?.smallID();
    if (s.owner !== null) {
      const owner = hub.player(s.owner);
      return html`<p class="mt-1.5 flex items-center gap-1.5 text-sm">
        ${
          s.owner === mine
            ? html`<span class="text-gold"
                  >${icon("check-mark", "size-3.5")}</span
                ><b class="text-gold">Yours</b>`
            : owner === null
              ? nothing
              : html`<i
                    class="size-2.5 rounded-full"
                    style="background:${colorOf(owner)}"
                  ></i
                  ><span>Held by ${landOf(owner)}</span>`
        }
      </p>`;
    }
    const rivals = s.sites.map((site) => {
      const who = hub.player(site.player);
      const own = site.player === mine;
      return html`<button
        class="ef-race"
        title="Show on the map"
        @click=${() => {
          hub.close();
          hub.look({ tile: site.tile });
        }}
      >
        <i
          class="size-2.5 flex-none rounded-full"
          style="background:${who === null ? "#888" : colorOf(who)}"
        ></i>
        <span class="truncate"
          >${own ? "You are building it" : who === null ? "" : landOf(who)}</span
        >
        <span class="ef-race-bar"
          ><i style="transform:scaleX(${site.progress})"></i
        ></span>
        <span>${clock(site.secondsLeft)}</span>
      </button>`;
    });
    const facts = html`<span
        class="flex items-center gap-1 ${
          s.status === "open" && missing > 0 ? "text-bad" : ""
        }"
        >${icon("coins", "size-3.5")}${renderNumber(s.price)}</span
      ><span class="flex items-center gap-1"
        >${icon("hourglass", "size-3.5")}${clock(s.seconds)}</span
      ><span>${GROUND_NAMES[def.ground]}</span>`;
    return html`<div
        class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-paper-dim"
      >
        ${facts}
      </div>
      ${rivals}
      ${
        s.status === "locked"
          ? html`<button
              class="ef-need"
              @click=${() => {
                hub.research(def.tech as TechId);
                hub.show("research");
              }}
            >
              ${icon("padlock", "size-3.5")}Needs
              ${techDef(def.tech as TechId).name}
            </button>`
          : s.status === "open"
            ? html`<button
                class="btn ${can ? "btn-main" : ""} mt-2 min-h-8 text-sm"
                ?disabled=${!can}
                @click=${() => this.begin(hub, def.id)}
              >
                ${
                  busy
                    ? "One wonder at a time"
                    : missing > 0
                      ? `${renderNumber(missing)} gold short`
                      : "Choose a place"
                }
              </button>`
            : nothing
      }`;
  }

  /** The same placement the build bar starts. */
  private begin(hub: PanelHub, wonder: WonderId): void {
    const { uiState, input } = hub.context;
    if (uiState.ghostStructure !== null) input.setGhostStructure(null);
    uiState.ghostWonder = wonder;
    input.setGhostStructure(UnitType.Wonder, "GUIclick");
    hub.close();
  }

  protected updated(changed: PropertyValues): void {
    super.updated(changed);
    const root = this.querySelector<HTMLElement>(".ef-window");
    if (root === null) {
      this.shown = false;
      return;
    }
    if (this.shown) return;
    this.shown = true;
    root.focus({ preventScroll: true });
    // At the first one there is something to do about.
    const now = wonderStates(this.hub!.context.game).find(
      (s) => s.status === "open" || s.status === "building",
    );
    const age = now?.def.age ?? this.hub!.age;
    const at = this.querySelector<HTMLElement>(`[data-age="${age}"]`);
    const scroll = this.querySelector<HTMLElement>(".ef-window-scroll")!;
    scroll.scrollTop = (at?.offsetTop ?? 0) - scroll.offsetTop;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-wonders": Wonders;
  }
}
