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
import { artOf } from "./WonderCard";
import { type WonderState, wonderStates } from "./wonderStates";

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
        <span class="ml-auto hidden flex-none text-paper-dim md:block"
          >Each takes a minute</span
        >
        ${closeButton(() => hub.close())}
      </header>
      <div class="hairline"></div>
      <div class="ef-window-scroll scroll-thin px-4 pb-4">
        ${AGES.map(
          (age, i) =>
            html`<div class="ef-wonder-age" data-age=${i}>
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

  /** A socket for each one built here: keep them all for three minutes and the game is won. */
  private heritage(hub: PanelHub): TemplateResult {
    const { raised, heritageAt: at } = hub.own!;
    return html`<div
      class="flex min-w-0 flex-1 items-center gap-3"
      title="Heritage victory"
    >
      <span class="flex flex-none gap-1">
        ${Array.from({ length: HERITAGE_WONDERS }, (_, i) => {
          const id = raised[i];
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
            ? `Build ${HERITAGE_WONDERS}, keep them ${HERITAGE_SECONDS / 60} minutes and you win`
            : html`<b class="text-gold"
                >You win in ${clock((at - hub.context.game.ticks()) / 10)}</b
              >`
        }</span
      >
    </div>`;
  }

  private card(hub: PanelHub, s: WonderState, busy: boolean): TemplateResult {
    const { def } = s;
    return html`<article
      class="ef-wonder ef-wonder-${s.status}"
      style="--c:${pathDef(def.path).color}"
    >
      <img
        src=${artOf(def.id)}
        alt=""
        width="520"
        height="320"
        loading="lazy"
        decoding="async"
      />
      <h4>${def.name}</h4>
      <p>${def.effect ?? describeMods(def.mods)[0]}</p>
      <div class="ef-wonder-foot">${this.foot(hub, s, busy)}</div>
    </article>`;
  }

  /** The one thing to know about it now: whose, how far, how much, or what it needs. */
  private foot(hub: PanelHub, s: WonderState, busy: boolean): TemplateResult {
    const { def, site } = s;
    if (s.owner !== null) {
      if (s.owner === hub.me?.smallID()) {
        const built = hub.own!.raised.includes(def.id);
        return html`<b class="text-gold"
          >${icon("check-mark", "size-3.5")}${
            built ? "You built it" : "Captured"
          }</b
        >`;
      }
      const owner = hub.player(s.owner);
      if (owner === null) return html`Taken`;
      return html`<i
          class="size-2.5 flex-none rounded-full"
          style="background:${colorOf(owner)}"
        ></i
        ><span class="truncate">Held by ${landOf(owner)}</span>`;
    }
    if (site !== null) {
      return html`<button
        class="ef-race"
        title="Show on the map"
        aria-label="You are building it. Show on the map"
        @click=${() => {
          hub.close();
          hub.look({ tile: site.tile });
        }}
      >
        <span class="ef-race-bar"
          ><i style="transform:scaleX(${site.progress})"></i
        ></span>
        <span class="tabular-nums">${clock(site.secondsLeft)}</span>
      </button>`;
    }
    if (s.status === "locked") {
      const tech = def.tech as TechId;
      return html`<button
        class="ef-need"
        @click=${() => {
          hub.research(tech);
          hub.show("research");
        }}
      >
        ${icon("padlock", "size-3.5")}Needs ${techDef(tech).name}
      </button>`;
    }
    const missing = s.price - Number(hub.me?.gold() ?? 0n);
    const price = html`${icon("coins", "size-4")}${renderNumber(s.price)}`;
    if (busy || missing > 0) {
      return html`<span
        class="ef-wonder-price"
        title=${
          busy ? "One wonder at a time" : `${renderNumber(missing)} gold short`
        }
        >${price}</span
      >`;
    }
    return html`<button
      class="btn btn-main"
      title=${def.coast === true ? "Needs the coast" : "Choose a place"}
      @click=${() => this.begin(hub, def.id)}
    >
      Build ${price}
    </button>`;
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
