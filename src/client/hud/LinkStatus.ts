import { html, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import { HudElement } from "./HudElement";

/** Blinks shorter than this aren't worth a word. */
const PATIENCE_MS = 700;

let linked = true;
let shown: LinkStatus | null = null;
const use = (status: LinkStatus): void => {
  shown = status;
};

/** For the session's `onLink`: the line to the room dropped, or is back. */
export function showLink(up: boolean): void {
  linked = up;
  shown?.changed();
}

/** Says when what is on screen isn't live. */
@customElement("ef-link-status")
export class LinkStatus extends HudElement {
  @state() private late = false;
  @state() private behind = false;
  private behindSince = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected start(): void {
    linked = true;
    use(this);
    this.keep(() => {
      clearTimeout(this.timer);
      if (shown === this) shown = null;
    });
  }

  /** Also told of every failed try, which mustn't start the wait over. */
  changed(): void {
    if (!linked) {
      this.timer ??= setTimeout(() => (this.late = true), PATIENCE_MS);
      return;
    }
    clearTimeout(this.timer);
    this.timer = undefined;
    this.late = false;
  }

  tick(): void {
    const now = performance.now();
    if (!this.game.isCatchingUp()) this.behindSince = 0;
    else if (this.behindSince === 0) this.behindSince = now;
    this.behind =
      this.behindSince !== 0 && now - this.behindSince > PATIENCE_MS;
  }

  render() {
    const text = this.late
      ? "Reconnecting"
      : this.behind
        ? "Catching up"
        : null;
    return text === null
      ? nothing
      : html`<div class="hud-link animate-fade" role="status">
          ${icon("hourglass", "size-4 animate-spin")}<span>${text}</span>
        </div>`;
  }
}
