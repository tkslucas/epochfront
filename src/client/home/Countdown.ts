import { html, LitElement } from "lit";
import { customElement, property } from "lit/decorators.js";
import { whileConnected } from "../Lifecycle";

/** Seconds left until `until`, a performance.now() time. */
@customElement("hm-countdown")
export class Countdown extends LitElement {
  @property({ attribute: false }) until = 0;

  constructor() {
    super();
    whileConnected(this, () => {
      const timer = setInterval(() => this.requestUpdate(), 200);
      return () => clearInterval(timer);
    });
  }

  protected createRenderRoot() {
    return this;
  }

  render() {
    const left = Math.max(
      0,
      Math.ceil((this.until - performance.now()) / 1000),
    );
    return html`${left}`;
  }
}
