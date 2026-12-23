import type { EventConstructor, GameEvent } from "@openfront/shared/EventBus";
import { LitElement } from "lit";
import { property } from "lit/decorators.js";
import type { Cleanup } from "../Lifecycle";
import type { GameContext } from "../Session";
import type { GameView, PlayerView } from "../view";

/** A piece of the HUD: light DOM, redrawn when the HUD ticks. */
export abstract class HudElement extends LitElement {
  @property({ attribute: false }) context: GameContext;
  private readonly undo: Cleanup[] = [];
  private started = false;

  protected createRenderRoot(): HTMLElement {
    return this;
  }

  connectedCallback(): void {
    super.connectedCallback();
    if (!this.started && this.context !== undefined) {
      this.started = true;
      this.start();
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.started = false;
    for (const off of this.undo.splice(0)) off();
  }

  /** Called on every connection: subscribe here. */
  protected start(): void {}

  /** Five times a second while the game runs. */
  tick(): void {
    this.requestUpdate();
  }

  protected keep(...cleanups: Cleanup[]): void {
    this.undo.push(...cleanups);
  }

  protected listen<T extends GameEvent>(
    type: EventConstructor<T>,
    handler: (event: T) => void,
  ): void {
    this.keep(this.context.bus.on(type, handler));
  }

  protected emit(event: GameEvent): void {
    this.context.bus.emit(event);
  }

  protected get game(): GameView {
    return this.context.game;
  }

  /** The local player, or null before they exist. */
  protected get me(): PlayerView | null {
    return this.context.game.myPlayer();
  }
}
