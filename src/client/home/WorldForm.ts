import type { WorldKind } from "@openfront/engine-api/Schemas";
import type { RoomSettings } from "@openfront/shared/Protocol";
import { type Twist, TWISTS } from "@openfront/shared/RoomDefaults";
import { html, LitElement, nothing, svg, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { coast } from "./coast";
import { icon } from "./icon";
import {
  DIFFICULTY_NAMES,
  KIND_NAMES,
  mapName,
  mapThumbnail,
  newSeed,
  REAL_MAPS,
  SIZE_NAMES,
  SPEED_NAMES,
  WORLD_CROWD,
  WORLD_KINDS,
} from "./worlds";

const LANDS: Record<WorldKind, string> = {
  continents: coast(18, 18, 12, 11, 2.1) + coast(46, 22, 12, 13, 5.3),
  pangaea: coast(32, 20, 23, 14.5, 3.4),
  archipelago:
    coast(12, 11, 6, 5, 1.2) +
    coast(31, 8, 5, 3.5, 2.7) +
    coast(51, 13, 7, 5, 4.1) +
    coast(22, 24, 6.5, 4.5, 6.2) +
    coast(41, 27, 7.5, 5, 7.9) +
    coast(10, 32, 4, 3, 9.4) +
    coast(57, 31, 3.5, 4, 3.3) +
    coast(29, 35, 3, 2, 8.8),
  inland_sea: coast(32, 20, 27, 17, 1.4, 0.7) + coast(33, 20, 13, 6.5, 6.6),
  highlands: coast(32, 20, 25, 15.5, 7.2, 0.8),
};
const PEAKS = "M15 24l5-9 4 6 5-11 6 10 3-5 6 10M24 31l4-6 4 5 4-7 5 8";

/** Every choice about a world and its rivals. Fires `change` with the settings. */
@customElement("hm-world-form")
export class WorldForm extends LitElement {
  @property({ attribute: false }) value: RoomSettings;

  protected createRenderRoot() {
    return this;
  }

  private set(change: Partial<RoomSettings>): void {
    this.value = { ...this.value, ...change };
    this.dispatchEvent(new CustomEvent("change", { detail: this.value }));
  }

  private setWorld(change: Partial<RoomSettings["world"]>): void {
    const world = { ...this.value.world, ...change };
    this.set({ world, ...(change.size && WORLD_CROWD[change.size]) });
  }

  private toggle(twist: Twist): void {
    const { twists } = this.value;
    const others = twists.filter((t) => t !== twist);
    this.set({
      twists: others.length < twists.length ? others : [...others, twist],
    });
  }

  private slider(
    key: "nations" | "tribes",
    label: string,
    max: number,
  ): TemplateResult {
    const value = this.value[key];
    return html`<section>
      <div class="flex items-baseline justify-between">
        <label class="hm-label" for="hm-${key}">${label}</label>
        <output class="font-bold">${value}</output>
      </div>
      <input
        id="hm-${key}"
        type="range"
        class="hm-range"
        min="0"
        max=${max}
        style="--at:${(value / max) * 100}%"
        .value=${live(String(value))}
        @input=${(e: Event) =>
          this.set({ [key]: Number((e.target as HTMLInputElement).value) })}
      />
    </section>`;
  }

  render() {
    const s = this.value;
    const made = s.map === "generated";
    return html`<div class="flex flex-col gap-5">
      <section>
        <div class="flex items-end justify-between gap-3">
          <h3 class="hm-label">World</h3>
          ${segments(
            { generated: "Generated", real: "Real places" },
            made ? "generated" : "real",
            (v) => this.set({ map: v === "real" ? REAL_MAPS[0] : "generated" }),
            "World source",
          )}
        </div>
        ${made ? this.kinds() : this.places()}
      </section>
      ${
        made
          ? html`<div class="grid gap-5 sm:grid-cols-[1fr_auto]">
              <section>
                <h3 class="hm-label mb-1.5">Size</h3>
                ${segments(
                  SIZE_NAMES,
                  s.world.size,
                  (size) => this.setWorld({ size }),
                  "Size",
                )}
              </section>
              <section>
                <label class="hm-label mb-1.5 block" for="hm-seed">Seed</label>
                <span class="flex gap-1.5">
                  <input
                    id="hm-seed"
                    class="field w-36"
                    inputmode="numeric"
                    autocomplete="off"
                    .value=${live(String(s.world.seed))}
                    @change=${(e: Event) => {
                      const typed = (e.target as HTMLInputElement).value;
                      const seed = Number(
                        typed.replace(/\D/g, "").slice(0, 10),
                      );
                      this.setWorld({ seed: Math.min(0xffff_ffff, seed || 1) });
                      this.requestUpdate();
                    }}
                  />
                  <button
                    class="btn size-10 p-0"
                    aria-label="Another seed"
                    data-tip="Another seed"
                    @click=${() => this.setWorld({ seed: newSeed() })}
                  >
                    ${icon("dice-six-faces-five")}
                  </button>
                </span>
              </section>
            </div>`
          : null
      }
      <div class="grid gap-5 sm:grid-cols-2">
        ${this.slider("nations", "Rival nations", 40)}
        ${this.slider("tribes", "Tribes", 100)}
      </div>
      <section>
        <h3 class="hm-label mb-1.5">Twists</h3>
        <div class="grid gap-2 sm:grid-cols-2">
          ${TWISTS.map(
            ({ id, name, does }) =>
              html`<button
                class="hm-twist"
                aria-pressed=${s.twists.includes(id)}
                @click=${() => this.toggle(id)}
              >
                <b>${name}</b><small>${does}</small>
              </button>`,
          )}
        </div>
      </section>
      <section>
        <h3 class="hm-label mb-1.5">Difficulty</h3>
        ${segments(
          DIFFICULTY_NAMES,
          s.difficulty,
          (d) => this.set({ difficulty: d }),
          "Difficulty",
        )}
      </section>
      <div>
        <section>
          <h3 class="hm-label mb-1.5">Speed</h3>
          ${segments(
            SPEED_NAMES,
            s.speed,
            (speed) => this.set({ speed }),
            "Speed",
          )}
          <p class="mt-1.5 text-sm text-paper-dim">
            ${
              s.speed === "blitz"
                ? "Technologies cost 40% less"
                : s.speed === "epic"
                  ? "Technologies cost 60% more"
                  : "Ages pass at the usual pace"
            }
          </p>
        </section>
      </div>
    </div>`;
  }

  private kinds() {
    const { kind } = this.value.world;
    return html`<div class="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
      ${WORLD_KINDS.map(
        (k) =>
          html`<button
            class="hm-tile"
            aria-pressed=${k === kind}
            @click=${() => this.setWorld({ kind: k })}
          >
            <svg viewBox="0 0 64 40" class="hm-land" aria-hidden="true">
              <path class="shoal" d=${LANDS[k]} />
              <path class="land" fill-rule="evenodd" d=${LANDS[k]} />
              ${k === "highlands" ? svg`<path d=${PEAKS} />` : nothing}
            </svg>
            <span>${KIND_NAMES[k]}</span>
          </button>`,
      )}
    </div>`;
  }

  private places() {
    return html`<div class="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
      ${REAL_MAPS.map(
        (map) =>
          html`<button
            class="hm-tile"
            aria-pressed=${map === this.value.map}
            @click=${() => this.set({ map })}
          >
            <img src=${mapThumbnail(map)} alt="" loading="lazy" />
            <span>${mapName(map)}</span>
          </button>`,
      )}
    </div>`;
  }
}

function segments<K extends string>(
  names: Record<K, string>,
  chosen: K,
  pick: (key: K) => void,
  label: string,
): TemplateResult {
  return html`<div class="hm-segments" role="group" aria-label=${label}>
    ${(Object.keys(names) as K[]).map(
      (key) =>
        html`<button aria-pressed=${key === chosen} @click=${() => pick(key)}>
          ${names[key]}
        </button>`,
    )}
  </div>`;
}

declare global {
  interface HTMLElementTagNameMap {
    "hm-world-form": WorldForm;
  }
}
