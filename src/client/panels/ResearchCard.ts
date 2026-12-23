import {
  AGES,
  LAST_AGE,
  TECHS_TO_ADVANCE,
} from "@openfront/engine-api/epoch/Ages";
import type { TechId } from "@openfront/engine-api/epoch/Techs";
import { html, nothing, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import { meter, ring } from "./bits";
import { PanelElement } from "./PanelElement";
import {
  ageAccent,
  clock,
  eurekaCount,
  suggestTechs,
  type TechState,
  techStates,
  techsToAdvance,
} from "./research";

const perSecond = (x: number): string =>
  x < 100 ? x.toFixed(1) : `${Math.round(x)}`;

/** What is being learned, or a few good things to learn. */
@customElement("ef-research-card")
export class ResearchCard extends PanelElement {
  @property({ type: Boolean }) compact = false;

  render() {
    const hub = this.hub;
    const own = hub?.own;
    if (hub === null || own === null || own === undefined) return nothing;
    const states = techStates(own, hub.age);
    const now = own.queue.length > 0 ? states.get(own.queue[0]) : undefined;
    if (this.compact) return this.pill(now, own.science);
    return html`<section class="panel overflow-hidden" aria-label="Research">
      ${this.age(own.known)}
      ${
        now === undefined
          ? this.choose(states)
          : this.learning(now, own.queue.length - 1)
      }
    </section>`;
  }

  /** The age, and how far the next one is. */
  private age(known: readonly TechId[]): TemplateResult {
    const { age } = this.hub!;
    const have = TECHS_TO_ADVANCE - techsToAdvance(known, age);
    return html`<div
      class="flex items-center gap-2 border-b border-brass/20 px-3 py-1.5"
    >
      <span class="text-age">${icon(AGES[age].icon, "size-5")}</span>
      <span class="flex-1 truncate font-title text-lg leading-6"
        >${AGES[age].name}</span
      >
      ${
        age < LAST_AGE
          ? html`<span
              class="flex gap-1"
              role="img"
              title="${have} of ${TECHS_TO_ADVANCE} to the ${AGES[age + 1].name}"
              aria-label="${have} of ${TECHS_TO_ADVANCE} to the ${AGES[age + 1].name}"
              >${Array.from(
                { length: TECHS_TO_ADVANCE },
                (_, i) =>
                  html`<i
                    class="size-2.5 rotate-45 rounded-[2px] border border-age ${
                      i < have ? "bg-age" : ""
                    }"
                  ></i>`,
              )}</span
            >`
          : nothing
      }
    </div>`;
  }

  private openTree = () => this.hub?.toggle("research");

  private pill(now: TechState | undefined, science: number): TemplateResult {
    const { hub } = this;
    return html`<button
      class="panel flex h-11 w-full items-center gap-2 rounded-full px-1.5 pr-3 text-left ${
        now === undefined ? "animate-glow" : ""
      }"
      aria-label="Technologies"
      @click=${this.openTree}
    >
      ${ring(
        now === undefined ? 0 : now.have / now.cost,
        "var(--color-science)",
        icon(now?.def.icon ?? "erlenmeyer", "size-4"),
        34,
        2.5,
      )}
      <span class="min-w-0 flex-1 leading-tight">
        <span class="block truncate text-sm font-bold"
          >${now?.def.name ?? "Research"}</span
        >
        <span class="block truncate text-xs text-paper-dim"
          >${
            now === undefined || hub === null
              ? `${perSecond(science)} science`
              : clock(now.seconds)
          }</span
        >
      </span>
    </button>`;
  }

  private learning(now: TechState, waiting: number): TemplateResult {
    const { def } = now;
    const count = eurekaCount(now);
    return html`<button
      class="ef-row block w-full p-3 text-left"
      title="Technologies (T)"
      @click=${this.openTree}
    >
      <span class="flex items-center gap-3">
        <span
          class="seal size-11 text-science"
          style="border-color:${ageAccent(def.age)}"
          >${icon(def.icon, "size-6")}</span
        >
        <span class="min-w-0 flex-1">
          <span class="flex items-baseline justify-between gap-2">
            <span class="truncate font-title text-lg leading-6"
              >${def.name}</span
            >
            <span class="flex-none text-sm font-bold"
              >${clock(now.seconds)}</span
            >
          </span>
          <span class="mt-1.5 block">
            ${meter(now.have / now.cost, "var(--color-science)")}
          </span>
        </span>
      </span>
      <span
        class="mt-2.5 flex items-center justify-between gap-2 text-sm text-paper-dim"
      >
        <span
          class="flex min-w-0 items-center gap-1.5 ${
            now.eureka ? "text-gold" : ""
          }"
        >
          ${icon(now.eureka ? "check-mark" : "light-bulb", "size-3.5")}
          <span class="truncate"
            >${def.eureka.text}${count === "" ? "" : ` ${count}`}</span
          >
        </span>
      </span>
      ${
        waiting > 0
          ? html`<span class="mt-1 block text-xs text-paper-faint"
              >${waiting} more in the queue</span
            >`
          : nothing
      }
    </button>`;
  }

  private choose(states: ReturnType<typeof techStates>): TemplateResult {
    const age = this.hub!.age;
    return html`<div class="p-3">
      <div class="flex items-center justify-between gap-2">
        <h2 class="panel-title text-lg">Choose what to learn</h2>
      </div>
      <div class="mt-2 flex flex-col gap-1.5">
        ${suggestTechs(states, age).map(
          ({ state, why }) =>
            html`<button
              class="ef-choice flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left"
              @click=${() => this.hub?.research(state.def.id)}
            >
              <span class="seal size-8 text-science"
                >${icon(state.def.icon, "size-4.5")}</span
              >
              <span class="min-w-0 flex-1 leading-tight">
                <span class="block truncate font-bold">${state.def.name}</span>
                <span
                  class="block truncate text-sm ${
                    state.eureka ? "text-gold" : "text-paper-dim"
                  }"
                  >${why}</span
                >
              </span>
              <span class="text-sm text-paper-dim"
                >${clock(state.seconds)}</span
              >
            </button>`,
        )}
      </div>
      <button
        class="btn btn-quiet mt-1.5 w-full text-sm"
        @click=${this.openTree}
      >
        All technologies <span class="keycap">T</span>
      </button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-research-card": ResearchCard;
  }
}
