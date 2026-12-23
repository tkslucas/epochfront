import type { Scout } from "@openfront/engine-api/epoch/State";
import { Cell } from "@openfront/engine-api/game/GameTypes";
import { html, nothing, type TemplateResult } from "lit";
import { customElement } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { landOf } from "../panels/bits";
import { PlayCueEvent } from "../sound/Sounds";
import { GoToPositionEvent } from "../TransformHandler";
import { icon } from "../ui/Icon";
import type { PlayerView } from "../view";
import { spies } from "./errand";
import { HudElement } from "./HudElement";
import { placeOf } from "./scoutNear";

/** Pixels between a mark and the edge of the screen. */
const EDGE = 26;

/** Rivals' scouts in our land: a soft sound as each comes in, and where they are. */
@customElement("ef-intruders")
export class Intruders extends HudElement {
  private inside = new Set<number>();
  private frame = 0;

  protected start(): void {
    this.keep(() => cancelAnimationFrame(this.frame));
  }

  tick(): void {
    const { me, game } = this;
    const found = new Set<number>();
    if (me?.isAlive() === true) {
      for (const s of game.epoch.scouts.values()) {
        if (this.trespasses(me, s)) found.add(s.id);
      }
    }
    const fresh = [...found].some((id) => !this.inside.has(id));
    if (fresh) this.emit(new PlayCueEvent("intruder"));
    if (found.size > 0 && this.frame === 0) this.follow();
    if (found.size > 0 || this.inside.size > 0) this.requestUpdate();
    this.inside = found;
  }

  private trespasses(me: PlayerView, s: Scout): boolean {
    const owner = this.game.playerBySmallID(s.player);
    if (!owner.isPlayer() || owner === me) return false;
    if (!spies(owner as PlayerView) || me.isFriendly(owner)) return false;
    const { x, y } = placeOf(this.context, s);
    const tile = this.game.ref(Math.floor(x), Math.floor(y));
    return this.game.ownerID(tile) === me.smallID();
  }

  /** Stays at the edge while the camera moves. */
  private follow(): void {
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.inside.size === 0) return;
      this.requestUpdate();
      this.follow();
    });
  }

  private mark(s: Scout): TemplateResult | typeof nothing {
    const { x, y } = placeOf(this.context, s);
    const at = this.context.stage.transform.worldToScreenCoordinates(
      new Cell(x, y),
    );
    const out = at.x < 0 || at.y < 0 || at.x > innerWidth || at.y > innerHeight;
    // The map itself shows who is in view.
    if (!out) return nothing;
    const dx = at.x - innerWidth / 2;
    const dy = at.y - innerHeight / 2;
    const k = Math.min(
      (innerWidth / 2 - EDGE) / Math.max(1, Math.abs(dx)),
      (innerHeight / 2 - EDGE) / Math.max(1, Math.abs(dy)),
    );
    const owner = this.game.playerBySmallID(s.player) as PlayerView;
    const place = `translate(${innerWidth / 2 + dx * k}px, ${innerHeight / 2 + dy * k}px)`;
    return html`<button
      class="hud-intruder"
      style="transform:${place};--turn:${Math.atan2(dy, dx)}rad;--who:${owner
        .territoryColor()
        .toHex()}"
      aria-label="A scout from ${landOf(owner)} is in your land"
      data-tip="A scout from ${landOf(owner)} is in your land"
      @click=${() => this.emit(new GoToPositionEvent(x, y))}
    >
      ${icon("spy", "size-5")}
    </button>`;
  }

  render() {
    const { scouts } = this.game.epoch;
    const here = [...this.inside].flatMap((id) => scouts.get(id) ?? []);
    return html`${repeat(
      here,
      (s) => s.id,
      (s) => this.mark(s),
    )}`;
  }
}
