import { AGES, TECHS_TO_ADVANCE } from "@openfront/engine-api/epoch/Ages";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import { techDef, TECHS } from "@openfront/engine-api/epoch/Techs";
import {
  strain,
  techCost,
  tradeShare,
} from "@openfront/engine-lib/epoch/Rules";
import { renderNumber, renderTroops } from "@openfront/engine-lib/Format";
import { html, nothing, type TemplateResult } from "lit";
import { customElement } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import type { PlayerView } from "../view";
import {
  ageOf,
  civOf,
  clock,
  emblem,
  landShare,
  modsAbout,
  share,
  small,
} from "./format";
import { HudElement } from "./HudElement";
import { type Said, tip, tipCard, tipRow } from "./Tooltip";
import { districtParts, resourcesFor } from "./yields";

const list = (names: string): Said =>
  names === "" ? nothing : tipRow("Resources", names);

/** Who you are, what you make, and how the game stands. */
@customElement("ef-top-bar")
export class TopBar extends HudElement {
  render() {
    const { me, game } = this;
    if (me === null) return nothing;
    const playing = !game.inSpawnPhase() && me.isAlive();
    return html`
      ${this.who(me)}
      ${
        playing
          ? html`<div class="hud-yields">
              ${this.gold(me)} ${this.troops(me)} ${this.science(me)}
              ${this.culture(me)}
            </div>`
          : html`<div class="hud-yields"></div>`
      }
      ${game.inSpawnPhase() ? nothing : this.standing(me)}
    `;
  }

  private who(me: PlayerView): TemplateResult {
    const civ = civOf(me);
    const age = ageOf(me);
    const own = this.game.epoch.own;
    const known =
      own?.known.filter((t) => techDef(t).age === me.age()).length ?? 0;
    return html`<button
      class="hud-who"
      aria-label="${civ?.name ?? me.displayName()}, ${age.name}"
      ${tip(
        () =>
          tipCard(civ?.trait ?? me.displayName(), [
            ...describeMods(civ?.mods ?? {}),
            civ?.effect ?? nothing,
            me.age() < AGES.length - 1
              ? html`<div class="mt-1.5">
                  ${tipRow(
                    `Technologies to the ${AGES[me.age() + 1].name}`,
                    `${Math.min(known, TECHS_TO_ADVANCE)} of ${TECHS_TO_ADVANCE}`,
                  )}
                </div>`
              : nothing,
          ]),
        { tap: true },
      )}
    >
      ${emblem(me, "md")}
      <span class="min-w-0 text-left leading-none">
        <span class="block truncate font-title text-lg leading-none"
          >${civ?.name ?? me.displayName()}</span
        >
        <span
          class="mt-0.5 block truncate text-[0.8rem] font-bold leading-none text-age"
          >${age.name}</span
        >
      </span>
    </button>`;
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
        return tipCard("Gold", [
          tipRow("Every second", `+${renderNumber(rate)}`),
          ...(trade > 0
            ? [tipRow("Ships and trains", `+${renderNumber(trade)}`)]
            : []),
          ...districts.map((p) =>
            tipRow(p.label, `+${renderNumber(p.perSecond)}`),
          ),
          ...(own === null
            ? []
            : [list(resourcesFor(own, "goldFlat", "gold"))]),
          ...modsAbout(mods, "gold", "trade", "train"),
          earned > 0
            ? tipRow("Earned by ships and trains", renderNumber(earned))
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
    const max = config.maxTroops(me);
    const full = me.troops() / Math.max(1, max);
    const growth = config.troopIncreaseRate(me) * 10;
    const tone =
      full > 0.92 ? "text-bad" : full > 0.75 ? "text-warn" : "text-good";
    const mods = me.epoch()?.mods ?? {};
    const away = me.outgoingAttacks().reduce((sum, a) => sum + a.troops, 0);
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
      meter: { full, tone },
      about: () =>
        tipCard("Troops", [
          tipRow("At home", renderTroops(me.troops())),
          away > 0 ? tipRow("Attacking", renderTroops(away)) : nothing,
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
    return this.knowledge(me, "science", "Science", "erlenmeyer");
  }

  private culture(me: PlayerView): TemplateResult {
    return this.knowledge(me, "culture", "Culture", "drama-masks");
  }

  private knowledge(
    me: PlayerView,
    what: "science" | "culture",
    name: string,
    glyph: string,
  ): TemplateResult {
    const own = this.game.epoch.own;
    const rate = own?.[what] ?? 0;
    const mods = me.epoch()?.mods ?? {};
    const { game } = this;
    const shares = landShare(game, me) * Math.max(2, game.epoch.players.size);
    const price = (n: number) => techCost(TECHS[0], "epic", 0, n);
    const dearer = Math.round((price(shares) / price(1) - 1) * 100);
    return this.figure({
      name,
      icon: glyph,
      color: what === "science" ? "text-science" : "text-culture",
      value: `+${small(rate)}`,
      about: () => {
        const parts = own === null ? [] : districtParts(me, own, what);
        // Before percentages, what districts don't explain is the people's own.
        const base =
          rate / (1 + (mods[what] ?? 0)) -
          parts.reduce((sum, p) => sum + p.perSecond, 0);
        return tipCard(name, [
          tipRow("Every second", `+${small(rate)}`),
          ...parts.map((p) => tipRow(p.label, `+${small(p.perSecond)}`)),
          base > 0.05 ? tipRow("Your people", `+${small(base)}`) : nothing,
          ...modsAbout(mods, what),
          what === "science" && dearer > 0
            ? `Technologies cost ${dearer}% more: you hold more than a fair share of the world`
            : nothing,
          ...(what === "culture" && own !== null
            ? [
                tipRow(
                  "Next doctrine",
                  `${Math.floor(own.cultureStored)} of ${Math.ceil(own.cultureNext)}`,
                ),
                list(resourcesFor(own, "cultureFlat")),
              ]
            : []),
        ]);
      },
    });
  }

  private standing(me: PlayerView): TemplateResult {
    const { game } = this;
    const seconds = game.elapsedGameSeconds();
    const land = landShare(game, me);
    const goal = game.config().percentageTilesOwnedToWin(seconds);
    const limit = me.epoch()?.reach ?? Infinity;
    const world = game.numLandTiles();
    // In the last age nothing is out of reach.
    const bounded = limit < world && me.isAlive();
    const full = me.numTilesOwned() / limit;
    const tone = full > 1 ? "text-bad" : full > 0.85 ? "text-warn" : "";
    const left = Math.round(strain(me.numTilesOwned(), limit) * 100);
    const shown = share(land);
    const most = share(limit / world);
    return html`<div class="hud-standing">
      <button
        class="hud-figure"
        aria-label=${bounded ? `Land ${shown} of ${most}` : `Land ${shown}`}
        ${tip(
          () =>
            tipCard("Land", [
              tipRow("Yours", shown),
              bounded ? tipRow("Your reach", most) : nothing,
              tipRow("To win", `${goal}%`),
              full > 1 ? tipRow("Your attacks' strength", `${left}%`) : nothing,
              bounded
                ? html`<span class="mt-1.5 block text-paper"
                    >Past your reach, your attacks weaken. Reach a new age to
                    hold more.</span
                  >`
                : nothing,
            ]),
          { tap: true },
        )}
      >
        ${icon("flying-flag", `size-4 ${tone || "text-paper-dim"}`)}
        <span class="hud-value ${tone}"
          >${shown}${
            bounded
              ? html`<span class="hud-max text-sm font-medium text-paper-dim">
                  of ${most}</span
                >`
              : nothing
          }</span
        >
      </button>
      <span class="hud-clock hud-value" role="timer" aria-label="Time played"
        >${clock(seconds)}</span
      >
    </div>`;
  }

  private figure(f: {
    name: string;
    icon: string;
    color: string;
    value: string | TemplateResult;
    rate?: string | TemplateResult;
    meter?: { full: number; tone: string };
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
          : html`<span class="hud-cap ${f.meter.tone}"
              ><i style="transform:scaleX(${f.meter.full.toFixed(3)})"></i
            ></span>`
      }
    </button>`;
  }
}
