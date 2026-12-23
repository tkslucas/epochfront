import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { icon } from "./icon";
import { roomLink } from "./rooms";

/** Copies a room's link, or shows it when the clipboard is out of reach. */
@customElement("hm-copy-link")
export class CopyLink extends LitElement {
  @property({ attribute: false }) code = "";
  @state() private said: "" | "copied" | "blocked" = "";

  protected createRenderRoot() {
    return this;
  }

  private async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(roomLink(this.code));
      this.said = "copied";
      setTimeout(() => (this.said = ""), 2200);
    } catch {
      this.said = "blocked";
    }
  }

  render() {
    if (this.said === "blocked") {
      return html`<input
        class="field w-52 text-sm"
        readonly
        aria-label="Link to this room"
        .value=${roomLink(this.code)}
        @focus=${(e: FocusEvent) => (e.target as HTMLInputElement).select()}
      />`;
    }
    return html`<button class="btn min-w-28" @click=${this.copy}>
      ${
        this.said === "copied"
          ? html`${icon("check-mark", "size-4")} Copied`
          : "Copy link"
      }
    </button>`;
  }
}
