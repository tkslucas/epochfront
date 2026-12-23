import type { LandmarkId } from "@openfront/engine-api/epoch/Landmarks";
import type { WonderId } from "@openfront/engine-api/epoch/Wonders";
import { html, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import { WonderCardEvent } from "../hud/events";
import type { Cleanup } from "../Lifecycle";
import { icon } from "../ui/Icon";
import { LORE } from "./lore";
import { PanelElement } from "./PanelElement";
import type { PanelHub } from "./PanelHub";
import type { Card } from "./story";
import "./wonder-card.css";

const ART = import.meta.glob<string>("./art/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
});
/** Its picture, taken from the model by `world/models/preview/art.mjs`. */
export const artOf = (id: WonderId | LandmarkId): string =>
  ART[`./art/${id}.webp`];

const SHOWN_MS = 14_000;
const LEAVE_MS = 260;

/** A wonder just built, taken or found, on a card in the style of its age. */
@customElement("ef-wonder-card")
export class WonderCard extends PanelElement {
  @state() private card: Card | null = null;
  @state() private leaving = false;
  private readonly waiting: Card[] = [];
  private timer = 0;

  protected attach(hub: PanelHub): Cleanup[] {
    return [
      hub.context.bus.on(WonderCardEvent, (e) => {
        this.waiting.push(e.card);
        if (this.card === null) this.next();
      }),
      () => clearTimeout(this.timer),
    ];
  }

  private next(): void {
    clearTimeout(this.timer);
    this.leaving = false;
    this.card = this.waiting.shift() ?? null;
    if (this.card !== null) this.stay();
  }

  private stay = (): void => {
    clearTimeout(this.timer);
    const hurry = this.waiting.length > 0 ? 0.6 : 1;
    this.timer = window.setTimeout(this.leave, SHOWN_MS * hurry);
  };

  private leave = (): void => {
    clearTimeout(this.timer);
    this.leaving = true;
    this.timer = window.setTimeout(() => this.next(), LEAVE_MS);
  };

  render() {
    const { card } = this;
    if (card === null) return nothing;
    const [text, by] = LORE[card.id];
    return keyed(
      card,
      html`<article
        class="ef-wc ${this.leaving ? "ef-leave" : ""}"
        data-age=${card.age}
        role="status"
        @pointerenter=${() => {
          if (!this.leaving) clearTimeout(this.timer);
        }}
        @pointerleave=${() => {
          if (!this.leaving) this.stay();
        }}
      >
        <div class="ef-wc-sheet"></div>
        <button
          class="ef-wc-art"
          title="Show on the map"
          @click=${() => this.hub?.look(card.look)}
        >
          <img src=${artOf(card.id)} alt="" width="520" height="320" />
        </button>
        <div class="ef-wc-text">
          <p class="ef-wc-note">${card.note}</p>
          <h3>${card.title}</h3>
          <p class="ef-wc-gives">${card.line}</p>
          <blockquote>
            <p>“${text}”</p>
            <cite>${by}</cite>
          </blockquote>
        </div>
        <i class="ef-wc-extra"></i>
        <button class="ef-wc-close" aria-label="Close" @click=${this.leave}>
          ${icon("cancel", "size-3")}
        </button>
      </article>`,
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-wonder-card": WonderCard;
  }
}
