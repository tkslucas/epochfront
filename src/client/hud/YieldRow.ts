import { TECHS } from "@openfront/engine-api/epoch/Techs";
import {
  interestOf,
  techCost,
  tradeShare,
} from "@openfront/engine-lib/epoch/Rules";
import { renderNumber, renderTroops } from "@openfront/engine-lib/Format";
import { html, nothing, type TemplateResult } from "lit";
import { customElement } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import type { PlayerView } from "../view";
import { landShare, modsAbout, small } from "./format";
import { HudElement } from "./HudElement";
import { type Said, tip, tipCard, tipRow } from "./Tooltip";
import { armyBar, armyOf } from "./troops";
import { districtParts, resourcesFor } from "./yields";

const list = (names: string): Said =>
  names === "" ? nothing : tipRow("Resources", names);

/** Troops, gold and science, over the build bar. */
@customElement("ef-yields")
export class Yields extends HudElement {
  render() {
    const { me } = this;
    if (me === null) return nothing;
    return html`<div class="hud-yields">
      ${this.troops(me)} ${this.gold(me)} ${this.science(me)}
    </div>`;
  }

  private gold(me: PlayerView): TemplateResult {
    const own = this.game.epoch.own;
    const rate = own?.goldRate ?? 0;
    const trade = own?.tradeRate ?? 0;
    const mods = me.epoch()?.mods ?? {};
    return this.figure({
      name: "Gold",
      icon: "two-coins",
      color: "text-gold",
      value: renderNumber(me.gold()),
      rate: `+${renderNumber(rate)}`,
      about: () => {
        const districts = own === null ? [] : districtParts(me, own, "gold");
        const earned = me.tradeGold() + me.trainGold() + me.piracyGold();
        const share = tradeShare(trade, me.age());
        const interest = interestOf(me);
        return tipCard("Gold", [
          tipRow("Every second", `+${renderNumber(rate)}`),
          ...(trade > 0
            ? [tipRow("Ships, caravans and trains", `+${renderNumber(trade)}`)]
            : []),
          ...districts.map((p) =>
            tipRow(p.label, `+${renderNumber(p.perSecond)}`),
          ),
          interest >= 1
            ? tipRow("Interest on savings", `+${renderNumber(interest)}`)
            : nothing,
          ...(own === null
            ? []
            : [list(resourcesFor(own, "goldFlat", "gold"))]),
          ...modsAbout(mods, "gold", "trade", "train"),
          earned > 0
            ? tipRow("Earned by trade", renderNumber(earned))
            : nothing,
          share < 0.9
            ? `The more trade brings in, the less each ship adds: now ${Math.round(share * 100)}%`
            : nothing,
        ]);
      },
    });
  }

  private troops(me: PlayerView): TemplateResult {
    const config = this.game.config();
    const army = armyOf(this.game, me);
    const { away, max } = army;
    const full = army.home / max;
    const growth = config.troopIncreaseRate(me) * 10;
    const tone =
      full > 0.92 ? "text-bad" : full > 0.75 ? "text-warn" : "text-good";
    const mods = me.epoch()?.mods ?? {};
    const own = this.game.epoch.own;
    return this.figure({
      name: "Troops",
      icon: "person",
      color: "text-troops",
      value: html`${renderTroops(me.troops())}<span
          class="hud-max text-sm font-medium text-paper-dim"
        >
          / ${renderTroops(max)}</span
        >`,
      rate: html`<span class=${tone}>+${renderTroops(growth)}</span>`,
      meter: { bar: armyBar(army), tone },
      about: () =>
        tipCard("Troops", [
          tipRow("At home", renderTroops(me.troops())),
          away > 0 ? tipRow("Away, attacking", renderTroops(away)) : nothing,
          tipRow("Maximum", renderTroops(max)),
          tipRow(
            "From cities",
            renderTroops(max - config.maxTroopsWithoutCities(me)),
          ),
          tipRow("Every second", `+${renderTroops(growth)}`),
          ...(own === null
            ? []
            : [list(resourcesFor(own, "troopCap", "troopGrowth"))]),
          ...modsAbout(mods, "troopCap", "troopGrowth", "cityTroops"),
          html`<span class="mt-1.5 block text-paper"
            >They grow fastest around half of the maximum</span
          >`,
        ]),
    });
  }

  private science(me: PlayerView): TemplateResult {
    const own = this.game.epoch.own;
    const rate = own?.science ?? 0;
    const mods = me.epoch()?.mods ?? {};
    const { game } = this;
    const shares = landShare(game, me) * Math.max(2, game.epoch.players.size);
    const price = (n: number) => techCost(TECHS[0], "epic", 0, n);
    const dearer = Math.round((price(shares) / price(1) - 1) * 100);
    return this.figure({
      name: "Science",
      icon: "erlenmeyer",
      color: "text-science",
      value: `+${small(rate)}`,
      about: () => {
        const parts = own === null ? [] : districtParts(me, own, "science");
        // Before percentages, what districts don't explain is the people's own.
        const allies = own?.taught.allies ?? 0;
        const abroad = own?.taught.trade ?? 0;
        const base =
          rate / (1 + (mods.science ?? 0)) -
          allies -
          abroad -
          parts.reduce((sum, p) => sum + p.perSecond, 0);
        return tipCard("Science", [
          tipRow("Every second", `+${small(rate)}`),
          ...parts.map((p) => tipRow(p.label, `+${small(p.perSecond)}`)),
          allies > 0 ? tipRow("Allies", `+${small(allies)}`) : nothing,
          abroad > 0 ? tipRow("Trade abroad", `+${small(abroad)}`) : nothing,
          base > 0.05 ? tipRow("Your people", `+${small(base)}`) : nothing,
          ...modsAbout(mods, "science"),
          allies + abroad > 0
            ? nothing
            : this.game.epoch.knows("philosophy")
              ? "Allies and trade with other civilizations would teach you more"
              : "With Philosophy, allies and trade abroad teach you more",
          dearer > 0
            ? `Technologies cost ${dearer}% more: you hold more than a fair share of the world`
            : nothing,
        ]);
      },
    });
  }

  private figure(f: {
    name: string;
    icon: string;
    color: string;
    value: string | TemplateResult;
    rate?: string | TemplateResult;
    meter?: { bar: TemplateResult; tone: string };
    about: () => TemplateResult;
  }): TemplateResult {
    return html`<button
      class="hud-figure"
      aria-label=${f.name}
      ${tip(f.about, { tap: true })}
    >
      ${icon(f.icon, `size-[1.15rem] ${f.color}`)}
      <span class="hud-value">${f.value}</span>
      ${
        f.rate === undefined
          ? nothing
          : html`<span class="hud-rate">${f.rate}</span>`
      }
      ${
        f.meter === undefined
          ? nothing
          : html`<span class="hud-cap ${f.meter.tone}">${f.meter.bar}</span>`
      }
    </button>`;
  }
}
