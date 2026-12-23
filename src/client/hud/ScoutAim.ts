import type { Scout } from "@openfront/engine-api/epoch/State";
import { Cell } from "@openfront/engine-api/game/GameTypes";
import {
  MAX_SCOUTS,
  scoutAt,
  suppliesLeft,
} from "@openfront/engine-lib/epoch/Scouts";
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
import { hasSpies, spyWords } from "./spyTarget";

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
      ? "No more can go out"
      : Number(me.gold()) < price
        ? "Not enough gold"
        : "";
  return { out, price, why };
}

export const priceWords = (price: number): string =>
  price === 0 ? "Free" : renderNumber(price);

/** Choosing where a scout goes, new or already out: the next click says. */
@customElement("ef-scout-aim")
export class ScoutAim extends HudElement {
  private pointer = { x: 0, y: 0 };
  private touch = false;
  /** The scout under the pointer. */
  private over: number | null = null;

  protected start(): void {
    const { uiState } = this.context;
    uiState.scoutAt = (x, y, reach) => this.scoutAt(x, y, reach);
    this.listen(AimScoutEvent, (e) => this.toggle(e.scout));
    this.listen(CloseViewEvent, () => this.stop());
    this.listen(MouseMoveEvent, (e) => {
      this.touch = false;
      this.pointer = { x: e.x, y: e.y };
      this.look();
      this.place();
    });
    this.listen(AimedEvent, (e) => {
      const { x, y } = this.context.stage.transform.screenToWorldCoordinates(
        e.x,
        e.y,
      );
      this.touch = e.touch;
      if (!this.game.isValidCoord(x, y)) return;
      const { aiming } = uiState;
      this.stop();
      const { me } = this;
      const tile = this.game.ref(x, y);
      if (typeof aiming === "number") {
        this.game.epoch.redirected.set(aiming, this.game.ticks());
        this.emit(new SendScoutEvent(tile, aiming));
      } else if (me === null || scoutState(this.game, me).why !== "") {
        this.emit(new PlayCueEvent("deny"));
      } else this.emit(new SendScoutEvent(tile));
    });
    this.keep(() => this.stop());
  }

  /** The nearest of the player's scouts to a point of the screen. */
  private scoutAt(x: number, y: number, reach: number): number | null {
    const { game, me } = this;
    let best: number | null = null;
    let least = reach;
    for (const s of game.epoch.scouts.values()) {
      if (s.player !== me?.smallID()) continue;
      const at = this.onScreen(s);
      // The figure stands on its place.
      const d = Math.hypot(at.x - x, at.y - 8 - y);
      if (d >= least) continue;
      least = d;
      best = s.id;
    }
    return best;
  }

  private onScreen(s: Scout): { x: number; y: number } {
    const { game } = this;
    const width = game.width();
    const { index, toward } = scoutAt(width, s.path, game.ticks() - s.from);
    const a = s.path[index];
    const b = s.path[Math.min(index + 1, s.path.length - 1)];
    return this.context.stage.transform.worldToScreenCoordinates(
      new Cell(
        game.x(a) + (game.x(b) - game.x(a)) * toward,
        game.y(a) + (game.y(b) - game.y(a)) * toward,
      ),
    );
  }

  private look(): void {
    const over = this.touch
      ? null
      : this.scoutAt(this.pointer.x, this.pointer.y, 20);
    if (this.context.uiState.aiming) this.requestUpdate();
    if (over === this.over) return;
    this.over = over;
    this.requestUpdate();
  }

  tick(): void {
    const { uiState } = this.context;
    const { scouts } = this.game.epoch;
    // It ran out of supplies while its next place was being chosen.
    if (typeof uiState.aiming === "number" && !scouts.has(uiState.aiming)) {
      this.stop();
    }
    this.look();
    if (this.over !== null) this.requestUpdate();
  }

  private toggle(scout?: number): void {
    const { uiState, input } = this.context;
    const { me } = this;
    if (uiState.aiming) return this.stop();
    if (me === null || !me.isAlive() || this.game.inSpawnPhase()) return;
    if (scout === undefined && scoutState(this.game, me).why !== "") {
      this.emit(new PlayCueEvent("deny"));
      return;
    }
    if (uiState.ghostStructure !== null) input.setGhostStructure(null);
    uiState.aiming = scout ?? "new";
    this.game.epoch.aimingSpy = hasSpies(this.game);
    this.touch = matchMedia("(pointer: coarse)").matches;
    this.requestUpdate();
  }

  private stop(): void {
    this.context.uiState.aiming = null;
    this.game.epoch.aimingSpy = false;
    this.requestUpdate();
  }

  private place(): void {
    const box = this.querySelector<HTMLElement>(".hud-aim");
    if (box === null || this.touch) return;
    beside(box, this.pointer.x, this.pointer.y, 18);
  }

  /** What a spy would do under the pointer. */
  private aimed(): string {
    const { me, game } = this;
    const { x, y } = this.context.stage.transform.screenToWorldCoordinates(
      this.pointer.x,
      this.pointer.y,
    );
    if (me === null || !game.isValidCoord(x, y)) return "";
    if (this.context.stage.seen(x, y) < 0.5) return "";
    return spyWords(game, me, game.ref(x, y));
  }

  private doing(s: Scout): string {
    const now = this.game.ticks();
    const { task } = s;
    if (task === null) {
      return `${Math.ceil(suppliesLeft(s, now) / 10)} s of supplies left`;
    }
    if (task.hides !== null) {
      return `Hiding for ${Math.max(0, Math.ceil((task.hides - now) / 10))} s`;
    }
    if (task.loot !== null) {
      return `Taking ${renderNumber(task.loot)} ${task.job} home`;
    }
    return {
      gold: "On the way to steal gold",
      science: "On the way to copy science",
      fort: "On the way to stop a fort",
    }[task.job];
  }

  updated(): void {
    this.place();
  }

  render() {
    const { aiming } = this.context.uiState;
    const over = this.game.epoch.scouts.get(this.over ?? -1);
    if (!aiming && over === undefined) return nothing;
    const spies = hasSpies(this.game);
    const text = !aiming
      ? `${this.doing(over!)}. Click to redirect`
      : this.aimed() ||
        (typeof aiming === "number" ? "Go here instead" : "Explore here");
    return html`<div
      class="hud-aim panel ${this.touch ? "hud-aim-touch" : ""}"
      role="status"
    >
      ${icon(spies ? "spy" : "spyglass", "size-5")}
      ${
        !this.touch
          ? text
          : spies
            ? "Tap where a rival makes gold or science, or a fort"
            : "Tap where to explore"
      }
    </div>`;
  }
}
