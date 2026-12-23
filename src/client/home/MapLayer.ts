import type { CivId } from "@openfront/engine-api/epoch/Civs";
import { LitElement } from "lit";
import { customElement, property } from "lit/decorators.js";
import { Backdrop } from "./backdrop/Backdrop";

/** The living map, while it is on the page. */
@customElement("ef-map")
export class MapLayer extends LitElement {
  @property({ attribute: false }) civ: CivId | null = null;
  private backdrop: Backdrop | null = null;

  protected createRenderRoot() {
    return this;
  }

  connectedCallback(): void {
    super.connectedCallback();
    // After the first paint: the page is usable before the map is drawn.
    requestAnimationFrame(() => {
      if (!this.isConnected || this.backdrop !== null) return;
      this.backdrop = new Backdrop(this, {
        civ: this.civ,
        quiet: () =>
          [...document.querySelectorAll("[data-quiet]")].map((el) =>
            el.getBoundingClientRect(),
          ),
      });
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.backdrop?.dispose();
    this.backdrop = null;
    delete this.dataset.ready;
  }

  updated(): void {
    this.backdrop?.setCiv(this.civ);
  }
}
