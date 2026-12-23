import { wonderDef } from "@openfront/engine-api/epoch/Wonders";
import { renderTroops } from "@openfront/engine-lib/Format";
import { html, nothing, type TemplateResult } from "lit";
import { customElement, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { GoToPlayerEvent } from "../TransformHandler";
import { icon } from "../ui/Icon";
import type { PlayerView } from "../view";
import { OpenDiplomacyEvent } from "./events";
import { ageOf, emblem, isTribe, landShare, share } from "./format";
import { HudElement } from "./HudElement";
import { tip } from "./Tooltip";

type Column = "land" | "age" | "wonders" | "troops";
const VALUE: Record<Column, (p: PlayerView) => number> = {
  land: (p) => p.numTilesOwned(),
  age: (p) => p.age() * 1000 + (p.epoch()?.techs ?? 0),
  wonders: (p) => p.epoch()?.wonders.length ?? 0,
  troops: (p) => p.troops(),
};
const COMPACT_ROWS = 5;

/** Who is ahead. */
@customElement("ef-leaderboard")
export class Leaderboard extends HudElement {
  @state() private wide = false;
  @state() private folded = false;
  @state() private by: Column = "land";
  private order: PlayerView[] = [];
  private orderedAt = -Infinity;

  protected start(): void {
    this.fit((compact) => (this.folded = compact));
  }

  private rank(): PlayerView[] {
    // Rows that jump about can't be read or clicked: reorder once a second.
    const now = performance.now();
    if (now - this.orderedAt > 1000) {
      this.orderedAt = now;
      const value = VALUE[this.by];
      this.order = this.game
        .players()
        .filter((p) => !isTribe(p) && p.isAlive())
        .sort((a, b) => value(b) - value(a) || VALUE.land(b) - VALUE.land(a));
    }
    return this.order;
  }

  private sort(by: Column): void {
    this.by = by;
    this.orderedAt = -Infinity;
  }

  render() {
    if (this.game.inSpawnPhase()) return nothing;
    const { me } = this;
    const ranked = this.rank();
    if (ranked.length === 0) return nothing;
    const mine = me === null ? -1 : ranked.indexOf(me);
    if (this.folded) {
      return html`<button
        class="panel hud-chip"
        aria-label="Show the leaderboard"
        @click=${() => (this.folded = false)}
      >
        ${icon("crown", "size-4 text-brass-light")}
        <b>${mine < 0 ? ranked.length : `${mine + 1} / ${ranked.length}`}</b>
      </button>`;
    }
    const rows = this.wide ? ranked : ranked.slice(0, COMPACT_ROWS);
    const apart = mine >= rows.length;
    return html`<section
      class="panel hud-board ${this.wide ? "hud-board-wide" : ""}"
      aria-label="Leaderboard"
    >
      <div class="scroll-thin max-h-[46vh] overflow-y-auto">
        <table class="w-full">
          ${this.wide ? this.heads() : nothing}
          <tbody>
            ${repeat(
              apart ? [...rows, me!] : rows,
              (p) => p.smallID(),
              (p) => this.row(p, ranked.indexOf(p), apart && p === me),
            )}
          </tbody>
        </table>
      </div>
      <div class="flex border-t border-brass/20">
        <button
          class="hud-more"
          aria-expanded=${this.wide}
          @click=${() => (this.wide = !this.wide)}
        >
          ${
            this.wide
              ? "Less"
              : ranked.length > COMPACT_ROWS
                ? `All ${ranked.length}`
                : "More"
          }
        </button>
        <button
          class="hud-more !flex-none px-3"
          aria-label="Hide the leaderboard"
          @click=${() => (this.folded = true)}
        >
          ${icon("cancel", "size-3")}
        </button>
      </div>
    </section>`;
  }

  private heads(): TemplateResult {
    const head = (by: Column, label: string) =>
      html`<th aria-sort=${this.by === by ? "descending" : "none"}>
        <button
          class=${this.by === by ? "text-paper" : ""}
          @click=${() => this.sort(by)}
        >
          ${label}
        </button>
      </th>`;
    return html`<thead>
      <tr>
        <th></th>
        <th class="!text-left">Civilization</th>
        ${head("age", "Age")} ${head("wonders", "Wonders")}
        ${head("troops", "Troops")} ${head("land", "Land")}
      </tr>
    </thead>`;
  }

  private goal(): number {
    const { game } = this;
    return game.config().percentageTilesOwnedToWin(game.elapsedGameSeconds());
  }

  private row(p: PlayerView, rank: number, apart: boolean): TemplateResult {
    const me = p === this.me;
    const age = ageOf(p);
    const wonders = p.epoch()?.wonders ?? [];
    const ally = this.me?.isFriendly(p) === true;
    return html`<tr
      class="${me ? "hud-mine" : ""} ${apart ? "hud-apart" : ""}"
      @click=${() => this.emit(new GoToPlayerEvent(p))}
      @contextmenu=${(e: Event) => {
        e.preventDefault();
        if (!me) this.emit(new OpenDiplomacyEvent(p));
      }}
    >
      <td class="text-paper-dim">${rank + 1}</td>
      <td>
        <button
          class="flex w-full min-w-0 items-center gap-2 text-left"
          aria-label="Look at ${p.displayName()}"
        >
          ${emblem(p, "xs")}
          <span class="min-w-0 truncate">${p.displayName()}</span>
          ${
            ally
              ? icon("shaking-hands", "size-3.5 text-good")
              : p.isTraitor()
                ? icon("broken-shield", "size-3.5 text-bad")
                : nothing
          }
        </button>
      </td>
      <td>
        <span
          class="text-paper-dim"
          ${tip(() => `${age.name}, ${p.epoch()?.techs ?? 0} technologies`)}
          >${icon(age.icon, "size-4")}</span
        >
      </td>
      ${
        this.wide
          ? html`<td
                ${tip(() =>
                  wonders.length === 0
                    ? nothing
                    : wonders.map((w) => wonderDef(w).name).join(", "),
                )}
              >
                ${wonders.length === 0 ? "" : wonders.length}
              </td>
              <td>${renderTroops(p.troops())}</td>`
          : nothing
      }
      <td class="font-bold" ${tip(() => `${this.goal()}% of the land wins`)}>
        ${share(landShare(this.game, p))}
      </td>
    </tr>`;
  }
}
