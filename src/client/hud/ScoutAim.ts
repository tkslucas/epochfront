import { MAX_SCOUTS } from "@openfront/engine-lib/epoch/Scouts";
import { renderNumber } from "@openfront/engine-lib/Format";
import { html, nothing } from "lit";
import { customElement } from "lit/decorators.js";
import {
  AimedEvent,
  AimScoutEvent,
  CloseViewEvent,
  MouseMoveEvent,
} from "../InputHandler";
import { PlayCueEvent } from "../sound/Sounds";
import { SendScoutEvent } from "../Transport";
import { icon } from "../ui/Icon";
import type { GameView, PlayerView } from "../view";
import { beside } from "./beside";
import { HudElement } from "./HudElement";

export interface ScoutState {
  out: number;
  price: number;
  /** Why none can go now, in a few words; "" when one can. */
  why: string;
}

export function scoutState(game: GameView, me: PlayerView): ScoutState {
  const out = [...game.epoch.scouts.values()].filter(
    (s) => s.player === me.smallID(),
  ).length;
  const price = game.epoch.own?.scoutPrice ?? 0;
  const why =
    out >= MAX_SCOUTS
      ? "Both scouts are out"
      : Number(me.gold()) < price
        ? "Not enough gold"
        : "";
  return { out, price, why };
}

export const priceWords = (price: number): string =>
  price === 0 ? "Free" : renderNumber(price);

/** Choosing where a scout goes: the next click on the map sends them. */
@customElement("ef-scout-aim")
export class ScoutAim extends HudElement {
  private pointer = { x: 0, y: 0 };
  private touch = false;

  protected start(): void {
    this.listen(AimScoutEvent, () => this.toggle());
    this.listen(CloseViewEvent, () => this.stop());
    this.listen(MouseMoveEvent, (e) => {
      this.touch = false;
      this.pointer = { x: e.x, y: e.y };
      this.place();
    });
    this.listen(AimedEvent, (e) => {
      const { x, y } = this.context.stage.transform.screenToWorldCoordinates(
        e.x,
        e.y,
      );
      this.touch = e.touch;
      if (!this.game.isValidCoord(x, y)) return;
      this.stop();
      const { me } = this;
      if (me === null || scoutState(this.game, me).why !== "") {
        this.emit(new PlayCueEvent("deny"));
      } else this.emit(new SendScoutEvent(this.game.ref(x, y)));
    });
    this.keep(() => this.stop());
  }

  private toggle(): void {
    const { uiState, input } = this.context;
    const { me } = this;
    if (uiState.aiming) return this.stop();
    if (me === null || !me.isAlive() || this.game.inSpawnPhase()) return;
    if (scoutState(this.game, me).why !== "") {
      this.emit(new PlayCueEvent("deny"));
      return;
    }
    if (uiState.ghostStructure !== null) input.setGhostStructure(null);
    uiState.aiming = true;
    this.touch = matchMedia("(pointer: coarse)").matches;
    this.requestUpdate();
  }

  private stop(): void {
    this.context.uiState.aiming = false;
    this.requestUpdate();
  }

  private place(): void {
    const box = this.querySelector<HTMLElement>(".hud-aim");
    if (box === null || this.touch) return;
    beside(box, this.pointer.x, this.pointer.y, 18);
  }

  updated(): void {
    this.place();
  }

  render() {
    if (!this.context.uiState.aiming) return nothing;
    return html`<div
      class="hud-aim panel ${this.touch ? "hud-aim-touch" : ""}"
      role="status"
    >
      ${icon("spyglass", "size-5")}
      ${this.touch ? "Tap where to explore" : "Explore here"}
    </div>`;
  }
}
