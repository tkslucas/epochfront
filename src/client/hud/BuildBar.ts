import { pathIndex } from "@openfront/engine-api/epoch/Paths";
import {
  BUILDINGS,
  type BuildingDef,
  buildingDef,
  buildingLook,
  LEFT_OUT,
  VOYAGE,
} from "@openfront/engine-api/epoch/Structures";
import {
  techDef,
  techFor,
  type TechId,
} from "@openfront/engine-api/epoch/Techs";
import { WONDERS } from "@openfront/engine-api/epoch/Wonders";
import {
  BuildMenus,
  type PlayerBuildableUnitType,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { renderNumber } from "@openfront/engine-lib/Format";
import { html, nothing, type TemplateResult } from "lit";
import { customElement, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import {
  AimScoutEvent,
  highlightTypesForUnit,
  ToggleStructureEvent,
  TogglePanelEvent,
  TouchGhostPlacementSelectEvent,
} from "../InputHandler";
import { PlayCueEvent } from "../sound/Sounds";
import { icon } from "../ui/Icon";
import type { GameView, PlayerView } from "../view";
import { wait, withArticle } from "./format";
import { gainRows } from "./gainRows";
import { HudElement } from "./HudElement";
import { BUILD_ACTION, keyFor } from "./keys";
import { priceWords, scoutState } from "./ScoutAim";
import { hasSpies } from "./spyTarget";
import { tip, tipCard } from "./Tooltip";
import { tradeGains } from "./trade";
import { buildGains } from "./upgrades";

/** What must stand before a unit can be used. */
export const NEEDS: Partial<Record<UnitType, UnitType>> = {
  [UnitType.Warship]: UnitType.Port,
  [UnitType.Bomber]: UnitType.MissileSilo,
  [UnitType.AtomBomb]: UnitType.MissileSilo,
};

export function isUnlocked(game: GameView, type: UnitType): boolean {
  const until = buildingDef(type)?.until;
  if (game.config().isUnitDisabled(type) || LEFT_OUT.has(type)) return false;
  if (until !== undefined && game.epoch.knows(until)) return false;
  const tech = techFor(type);
  return tech === null || game.epoch.knows(tech);
}

/** On the bar: known, and for strikes, with something to launch them. */
export function isOffered(
  game: GameView,
  me: PlayerView,
  def: BuildingDef,
): boolean {
  if (!isUnlocked(game, def.type)) return false;
  return def.group !== "strike" || me.totalUnitLevels(NEEDS[def.type]!) > 0;
}

const GLINT_MS = 9000;
const COST_EVERY_MS = 900;

/** Widths in rem, gap included, of an open slot and a locked one. */
const OPEN = 3.6;
const LOCKED = 2.25;
/** Pixels kept free on each side, for the map and the small news. */
const SIDES = 250;

/** Everything there is to put on the map: what isn't known yet waits, locked. */
@customElement("ef-build-bar")
export class BuildBar extends HudElement {
  @state() private costs = new Map<UnitType, number>();
  private costsAt = 0;
  private asking = false;
  /** When each building first showed up here. */
  private readonly since = new Map<string, number>();

  tick(): void {
    const { me } = this;
    if (me !== null && !this.asking) {
      const now = performance.now();
      if (now - this.costsAt > COST_EVERY_MS) {
        this.costsAt = now;
        this.asking = true;
        me.buildables(undefined, BuildMenus.types)
          .then((list) => {
            this.costs = new Map(list.map((b) => [b.type, Number(b.cost)]));
          })
          .catch((e: unknown) => console.warn(e))
          .finally(() => (this.asking = false));
      }
    }
    super.tick();
  }

  private select(type: PlayerBuildableUnitType, touch: boolean): void {
    const { uiState, input } = this.context;
    if (uiState.ghostStructure === type) {
      input.setGhostStructure(null);
    } else {
      uiState.ghostWonder = null;
      input.setGhostStructure(type, "GUIclick");
      this.emit(new ToggleStructureEvent([...highlightTypesForUnit(type)]));
      if (touch) this.emit(new TouchGhostPlacementSelectEvent());
      // Later presses of the same key belong to the map, not to this button.
      (document.activeElement as HTMLElement | null)?.blur();
    }
    this.requestUpdate();
  }

  private highlight(type: PlayerBuildableUnitType | null): void {
    if (this.context.uiState.ghostStructure !== null) return;
    this.emit(
      new ToggleStructureEvent(
        type === null ? null : [...highlightTypesForUnit(type)],
      ),
    );
  }

  /** The unlock that is nearest: being researched, or the cheapest left. */
  private next(): { def: BuildingDef; tech: TechId } | null {
    const { game } = this;
    const own = game.epoch.own;
    if (own === null) return null;
    let best: { def: BuildingDef; tech: TechId } | null = null;
    let least = Infinity;
    for (const def of BUILDINGS) {
      const tech = techFor(def.type);
      if (
        tech === null ||
        def.type === UnitType.AtomBomb ||
        game.config().isUnitDisabled(def.type)
      ) {
        continue;
      }
      if (game.epoch.knows(tech)) continue;
      const queued = own.queue.indexOf(tech);
      const rank =
        queued >= 0
          ? queued - 100
          : techDef(tech).age * 10 + pathIndex(techDef(tech).path);
      if (rank < least) {
        least = rank;
        best = { def, tech };
      }
    }
    return best;
  }

  /** New to the bar, but not when it is all new: a game just loaded. */
  private glints(key: string, first: boolean): boolean {
    let at = this.since.get(key);
    if (at === undefined) {
      at = first ? -Infinity : performance.now();
      this.since.set(key, at);
    }
    return performance.now() - at < GLINT_MS;
  }

  render() {
    const { me, game } = this;
    if (me === null) return nothing;
    const first = this.since.size === 0 && game.epoch.own !== null;
    if (game.epoch.own === null) return nothing;
    // Of two strikes only the one for now: the other takes its place.
    const later = BUILDINGS.some((b) => b.until && !game.epoch.knows(b.until));
    const all = BUILDINGS.filter(
      (b) =>
        !game.config().isUnitDisabled(b.type) &&
        !(b.until && game.epoch.knows(b.until)) &&
        !(later && b.type === UnitType.AtomBomb),
    );
    const wonders = WONDERS.some((w) => game.epoch.knows(w.tech));
    const next = this.next()?.def.type;
    const open = all.filter((b) => isUnlocked(game, b.type)).length;
    const wide = (open + 2) * OPEN + (all.length - open) * LOCKED + 2;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const tall = wide * rem > innerWidth - 2 * SIDES;
    const group = (
      defs: readonly BuildingDef[],
      after?: unknown,
      before?: unknown,
    ) =>
      html`<div class="hud-group" role="group">
        ${before ?? nothing}${repeat(
          defs,
          (d) => d.type,
          (d) =>
            isUnlocked(game, d.type)
              ? this.item(me, d, first)
              : this.locked(d, d.type === next),
        )}${after ?? nothing}
      </div>`;
    const of = (name: BuildingDef["group"]) =>
      all.filter((b) => b.group === name);
    return html`<div
      class="hud-build scroll-thin ${tall ? "hud-build-tall" : ""}"
      role="toolbar"
      aria-label="Build"
    >
      <div class="hud-tier">
        ${group(of("unit"), undefined, this.scout(me, first))}
        ${group(of("district"), wonders ? this.wonders(first) : undefined)}
      </div>
      <div class="hud-tier">
        ${group(of("military"))} ${group(of("strike"))}
      </div>
    </div>`;
  }

  private item(
    me: PlayerView,
    def: BuildingDef,
    first: boolean,
  ): TemplateResult {
    const type = def.type as PlayerBuildableUnitType;
    const { name, icon: picture, does } = me.building(type);
    const cost = this.costs.get(type);
    const gold = Number(me.gold());
    const needs = NEEDS[type];
    const missing = needs !== undefined && me.totalUnitLevels(needs) === 0;
    const short = cost !== undefined && gold < cost;
    const rate = this.game.epoch.own?.goldRate ?? 0;
    const seconds = short && rate > 0 ? (cost - gold) / rate : null;
    const done = type === UnitType.Spaceport && this.voyageDone(me);
    const levels = def.group === "strike" ? 0 : me.totalUnitLevels(type);
    const selected = this.context.uiState.ghostStructure === type;
    const key = keyFor(this.context.settings, BUILD_ACTION[type] ?? "");
    const stage =
      type === UnitType.Spaceport && !done
        ? VOYAGE[Math.min(levels, VOYAGE.length - 1)]
        : null;
    const early = stage !== null && !this.game.epoch.knows(stage.tech);
    const disabled = short || missing || early || done || cost === undefined;
    return html`<button
      class="hud-slot ${selected ? "on" : ""} ${
        this.glints(type, first) ? "hud-new" : ""
      }"
      aria-disabled=${disabled}
      aria-pressed=${selected}
      aria-label="${name}${
        cost === undefined ? "" : `, ${renderNumber(cost)} gold`
      }"
      @pointerup=${(e: PointerEvent) => {
        if (e.pointerType === "touch" && !disabled) {
          e.preventDefault();
          this.touched = true;
        }
      }}
      @click=${() => {
        const { touched } = this;
        this.touched = false;
        if (!disabled || selected) this.select(type, touched);
        else if (cost !== undefined) this.emit(new PlayCueEvent("deny"));
      }}
      @mouseenter=${() => this.highlight(type)}
      @mouseleave=${() => this.highlight(null)}
      ${tip(() =>
        tipCard(
          name,
          [
            stage === null ? does : `${stage.name}. ${does}`,
            gainRows([
              ...buildGains(this.game, me, type),
              ...tradeGains(this.game, me, type, null, () => 1),
            ]),
            cost === undefined
              ? nothing
              : html`<span class="text-gold">${renderNumber(cost)} gold</span
                  >${seconds === null ? "" : `, in ${wait(seconds)}`}`,
            missing
              ? `Needs ${withArticle(me.building(needs).name)}`
              : early
                ? `Needs ${techDef(stage.tech).name}`
                : "",
          ],
          key,
        ),
      )}
    >
      ${key === "" ? nothing : html`<span class="hud-key">${key}</span>`}
      ${levels > 0 ? html`<span class="hud-count">${levels}</span>` : nothing}
      ${icon(picture, "size-7")}
      <span class="hud-cost"
        >${cost === undefined ? "" : renderNumber(cost)}</span
      >
      ${
        short
          ? html`${
                seconds === null
                  ? nothing
                  : html`<span class="hud-wait">${wait(seconds)}</span>`
              }<span class="hud-saving"
                ><i style="transform:scaleX(${(gold / cost).toFixed(3)})"></i
              ></span>`
          : nothing
      }
    </button>`;
  }
  private touched = false;

  private scout(me: PlayerView, first: boolean): TemplateResult {
    const { out, price, why } = scoutState(this.game, me);
    const key = keyFor(this.context.settings, "sendScout");
    const aiming = this.context.uiState.aiming === "new";
    const spies = hasSpies(this.game);
    const name = spies ? "Spy" : "Scout";
    return html`<button
      class="hud-slot ${aiming ? "on" : ""} ${
        this.glints("scout", first) ? "hud-new" : ""
      }"
      aria-disabled=${why !== "" && !aiming}
      aria-pressed=${aiming}
      aria-label="${name}, ${priceWords(price)}"
      @click=${() => {
        this.emit(new AimScoutEvent());
        (document.activeElement as HTMLElement | null)?.blur();
        this.requestUpdate();
      }}
      ${tip(() =>
        tipCard(
          name,
          [
            spies
              ? "Send one to a rival's building. In commerce or industry they steal gold, in a city they copy science, and a fort they stop for 20 s. What they take counts once they are back on your land or an ally's. Forts catch spies who come close"
              : "Goes where you send them, then wanders until supplies run out. Your land and your allies' use none. Villages and natural wonders restock them. Click a scout to send it elsewhere",
            html`<span class="text-gold"
              >${price === 0 ? "Free" : `${renderNumber(price)} gold${out > 0 ? ", less once one is back or gone" : ", more while others are out"}`}</span
            >`,
            why,
          ],
          key,
        ),
      )}
    >
      ${key === "" ? nothing : html`<span class="hud-key">${key}</span>`}
      ${out > 0 ? html`<span class="hud-count">${out}</span>` : nothing}
      ${icon(spies ? "spy" : "spyglass", "size-7")}
      <span class="hud-cost">${priceWords(price)}</span>
    </button>`;
  }

  private voyageDone(me: PlayerView): boolean {
    return me.totalUnitLevels(UnitType.Spaceport) >= VOYAGE.length;
  }

  private wonders(first: boolean): TemplateResult {
    const held = this.me?.epoch()?.wonders.length ?? 0;
    const key = keyFor(this.context.settings, "openWonders");
    return html`<button
      class="hud-slot ${this.glints("wonders", first) ? "hud-new" : ""}"
      aria-label="Wonders"
      @click=${() => this.emit(new TogglePanelEvent("wonders"))}
      ${tip(() => tipCard("Wonders", ["One of each in the world"], key))}
    >
      ${key === "" ? nothing : html`<span class="hud-key">${key}</span>`}
      ${held > 0 ? html`<span class="hud-count">${held}</span>` : nothing}
      ${icon("great-pyramid", "size-7 text-brass-light")}
      <span class="hud-cost !text-paper-dim">Wonders</span>
    </button>`;
  }

  private locked(def: BuildingDef, next: boolean): TemplateResult {
    const { name, age } = techDef(techFor(def.type)!);
    const { name: title, does } = buildingLook(
      def.type,
      Math.max(def.from, age),
      false,
    );
    return html`<button
      class="hud-slot hud-locked ${next ? "hud-next" : ""}"
      aria-label="${title}, comes with ${name}"
      @click=${() => this.emit(new TogglePanelEvent("research"))}
      ${tip(() =>
        tipCard(title, [
          does,
          html`Comes with <span class="text-science">${name}</span>`,
        ]),
      )}
    >
      ${icon(def.icon, "size-5")}
      <span class="hud-cost">${icon("padlock", "size-3")}</span>
    </button>`;
  }
}
