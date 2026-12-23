import { LitElement } from "lit";
import type { Cleanup } from "../Lifecycle";
import type { GameContext } from "../Session";
import { hubOf, type PanelHub } from "./PanelHub";

/** A piece of interface that redraws with the game. Uses the page's styles. */
export abstract class PanelElement extends LitElement {
  private current: GameContext | null = null;
  private off: Cleanup | null = null;
  protected hub: PanelHub | null = null;

  get context(): GameContext | null {
    return this.current;
  }
  set context(context: GameContext | null) {
    if (this.current === context) return;
    this.stop();
    this.current = context;
    if (this.isConnected) this.start();
    this.requestUpdate();
  }

  protected createRenderRoot(): HTMLElement {
    return this;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.start();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.stop();
  }

  /** Subscriptions that last while the element is on the page. */
  protected attach(_hub: PanelHub): Cleanup[] {
    return [];
  }

  private start(): void {
    if (this.current === null || this.off !== null) return;
    this.hub = hubOf(this.current);
    const offs = [
      this.hub.subscribe(() => this.requestUpdate()),
      ...this.attach(this.hub),
    ];
    this.off = () => offs.forEach((off) => off());
  }

  private stop(): void {
    this.off?.();
    this.off = null;
    this.hub = null;
  }
}
