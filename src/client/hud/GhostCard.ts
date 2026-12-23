import { VOYAGE } from "@openfront/engine-api/epoch/Structures";
import { wonderDef } from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  type BuildableUnit,
  Cell,
  type PlayerBuildableUnitType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import {
  ADJACENT,
  adjacency,
  type Adjacency,
} from "@openfront/engine-lib/epoch/Rules";
import { renderNumber } from "@openfront/engine-lib/Format";
import { html, nothing, type TemplateResult } from "lit";
import { customElement, state } from "lit/decorators.js";
import {
  ConfirmGhostStructureEvent,
  MouseMoveEvent,
  TouchGhostPlacementEvent,
  TouchGhostPlacementMoveEvent,
  TouchGhostPlacementSelectEvent,
} from "../InputHandler";
import { icon } from "../ui/Icon";
import { beside } from "./beside";
import { signed, small } from "./format";
import { gainRows } from "./gainRows";
import { HudElement } from "./HudElement";
import { placementProblem } from "./placement";
import { tradeGains } from "./trade";
import { buildGains, income, upgradeGains } from "./upgrades";

const ADJACENT_TYPES: readonly UnitType[] = ADJACENT;

/** Room for the ghost and the price drawn under it. */
const ASIDE_PX = 36;

/** What a building would do where it is being placed, beside the cursor. */
@customElement("ef-ghost-card")
export class GhostCard extends HudElement {
  @state() private tile: TileRef | null = null;
  @state() private answer: BuildableUnit | null = null;
  @state() private near: Adjacency = { total: 0, parts: [] };
  private pointer = { x: 0, y: 0 };
  private touch = false;
  /** The finger moved since the tile was last read. */
  private moved = false;
  private frame = 0;
  private asked = "";
  private asking = false;

  protected start(): void {
    this.listen(MouseMoveEvent, (e) => {
      this.touch = false;
      this.pointer = { x: e.x, y: e.y };
      this.follow();
    });
    const touched = (e: { x: number; y: number }) => {
      this.touch = this.moved = true;
      this.pointer = { x: e.x, y: e.y };
      this.follow();
    };
    this.listen(TouchGhostPlacementEvent, touched);
    this.listen(TouchGhostPlacementMoveEvent, touched);
    this.listen(TouchGhostPlacementSelectEvent, () => {
      this.touch = true;
      this.tile = null;
      this.answer = null;
      this.requestUpdate();
    });
    this.keep(() => cancelAnimationFrame(this.frame));
  }

  private get type(): PlayerBuildableUnitType | null {
    return this.context.uiState.ghostStructure;
  }

  tick(): void {
    this.asked = "";
    this.follow();
    super.tick();
  }

  private follow(): void {
    if (this.type === null || this.frame !== 0) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.aim();
      this.place();
      this.ask();
    });
  }

  /** The tile under the pointer. */
  private aim(): void {
    const { transform } = this.context.stage;
    const cell = transform.screenToWorldCoordinates(
      this.pointer.x,
      this.pointer.y,
    );
    const at = this.game.isValidCoord(cell.x, cell.y)
      ? this.game.ref(cell.x, cell.y)
      : null;
    // A finger's choice stays on its tile while the camera moves.
    if (!this.touch || this.moved) this.tile = at;
    this.moved = false;
  }

  private place(): void {
    let { x, y } = this.pointer;
    if (this.touch && this.tile !== null) {
      ({ x, y } = this.context.stage.transform.worldToScreenCoordinates(
        new Cell(this.game.x(this.tile), this.game.y(this.tile)),
      ));
    }
    const box = this.querySelector<HTMLElement>(".hud-ghost");
    if (box !== null) beside(box, x, y, ASIDE_PX);
  }

  private ask(): void {
    const { type, tile, me } = this;
    if (type === null || tile === null || me === null || this.asking) return;
    const key = `${type}:${tile}`;
    if (key === this.asked) return;
    this.asked = key;
    this.near = ADJACENT_TYPES.includes(type)
      ? adjacency(this.game, this.game.epoch.features.values(), me, type, tile)
      : { total: 0, parts: [] };
    this.asking = true;
    me.buildables(tile, [type], !!this.context.uiState.preventStacking)
      .then(([unit]) => (this.answer = unit ?? null))
      .catch((e: unknown) => console.warn(e))
      .finally(() => {
        this.asking = false;
        if (this.type !== null && `${this.type}:${this.tile}` !== this.asked) {
          this.follow();
        }
      });
  }

  updated(): void {
    this.place();
  }

  render() {
    const { type, me } = this;
    if (type === null || me === null) return nothing;
    const body = this.tile === null ? null : this.body(type);
    return html`${
      body === null ? nothing : html`<div class="hud-ghost panel">${body}</div>`
    }
    ${this.touch ? this.confirm(type) : nothing}`;
  }

  private nameOf(type: PlayerBuildableUnitType): string {
    const wonder = this.context.uiState.ghostWonder;
    return type === UnitType.Wonder && wonder !== null
      ? wonderDef(wonder).name
      : this.me!.building(type).name;
  }

  private body(type: PlayerBuildableUnitType): TemplateResult | null {
    const { answer, near } = this;
    const { stage } = this.context;
    const why = this.problem(type);
    const grown =
      answer?.type === type &&
      answer.canUpgrade !== false &&
      !this.context.uiState.preventStacking
        ? this.game.unit(answer.canUpgrade)
        : undefined;
    const level = grown?.level();
    const more = this.context.uiState.upgradeMultiplier || 1;
    const gains = [
      ...(level === undefined && !ADJACENT_TYPES.includes(type)
        ? buildGains(this.game, this.me!, type)
        : []),
      ...tradeGains(this.game, this.me!, type, this.tile, stage.seen),
    ];
    if (why === null && level === undefined && gains.length === 0) {
      // Nothing the ghost itself doesn't already say.
      return type === UnitType.Wonder ? html`${this.nameOf(type)}` : null;
    }
    const y = income(this.me!, type, 1, near.total);
    const [amount, unit] =
      y.science > 0
        ? [`+${small(y.science)}`, "science"]
        : [`+${renderNumber(y.gold)}`, "gold"];
    const color = {
      science: "text-science",
      gold: "text-gold",
    }[unit];
    return html`
      ${
        why !== null
          ? html`<div class="flex items-center gap-1.5 font-bold text-bad">
              ${icon("cancel", "size-3.5")}${why}
            </div>`
          : level !== undefined
            ? html`<div class="flex items-center gap-1.5 font-bold text-good">
                  ${icon("upgrade", "size-4")}${
                    type === UnitType.Spaceport
                      ? VOYAGE[Math.min(level, VOYAGE.length - 1)].name
                      : `Upgrade to level ${level + more}`
                  }
                </div>
                ${upgradeGains(this.game, grown!, more).map(
                  (l) => html`<div class="mt-0.5">${l}</div>`,
                )}`
            : nothing
      }
      ${
        ADJACENT_TYPES.includes(type) && level === undefined
          ? html`<div class="${why !== null ? "mt-1 opacity-60" : ""}">
              <div class="flex items-baseline gap-1.5">
                <b class="text-lg leading-none ${color}">${amount}</b>
                <span class="text-paper-dim">${unit} per second</span>
              </div>
              ${near.parts.map(
                (p) =>
                  html`<div class="mt-0.5 flex gap-1.5">
                    <b class="w-8 text-good">${signed(p.value)}</b>${p.label}
                  </div>`,
              )}
            </div>`
          : nothing
      }
      ${gainRows(gains, why !== null)}
    `;
  }

  private problem(type: PlayerBuildableUnitType): string | null {
    const { answer, tile } = this;
    return answer?.type === type && tile !== null
      ? placementProblem(this.context, this.me!, tile, answer)
      : null;
  }

  private confirm(type: PlayerBuildableUnitType): TemplateResult {
    const ready =
      this.tile !== null && this.answer !== null && this.problem(type) === null;
    return html`<div class="hud-confirm panel">
      <span class="mr-auto truncate pl-1 font-bold"
        >${
          this.tile === null
            ? `Tap where to put the ${this.nameOf(type).toLowerCase()}`
            : this.nameOf(type)
        }</span
      >
      <button
        class="btn"
        @click=${() => {
          this.context.input.setGhostStructure(null);
          this.requestUpdate();
        }}
      >
        Cancel
      </button>
      <button
        class="btn btn-main"
        ?disabled=${!ready}
        @click=${() => {
          this.emit(new ConfirmGhostStructureEvent(true));
          this.requestUpdate();
        }}
      >
        Build
      </button>
    </div>`;
  }
}
