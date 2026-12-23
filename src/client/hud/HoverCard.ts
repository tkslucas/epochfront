import {
  landmarkDef,
  type LandmarkId,
} from "@openfront/engine-api/epoch/Landmarks";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import { pathDef } from "@openfront/engine-api/epoch/Paths";
import {
  resourceDef,
  type ResourceId,
} from "@openfront/engine-api/epoch/Resources";
import type { Feature, Scout } from "@openfront/engine-api/epoch/State";
import { techDef, type TechId } from "@openfront/engine-api/epoch/Techs";
import { WONDERS, type WonderDef } from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  Cell,
  PlayerType,
  Relation,
  Structures,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { renderNumber, renderTroops } from "@openfront/engine-lib/Format";
import { maxHealthWithVeterancy } from "@openfront/engine-lib/game/Veterancy";
import { html, nothing, type TemplateResult } from "lit";
import { customElement, state } from "lit/decorators.js";
import { on } from "../Lifecycle";
import { ageTitle } from "../ui/ageTitle";
import { icon } from "../ui/Icon";
import type { PlayerView, UnitView } from "../view";
import { beside } from "./beside";
import { spies } from "./errand";
import { civOf, emblem, isTribe, small, wait } from "./format";
import { gainRows } from "./gainRows";
import { HudElement } from "./HudElement";
import { placeOf, scoutNear } from "./scoutNear";
import { tradeGains } from "./trade";
import { armyBar, armyOf } from "./troops";
import { income, upgradeGains } from "./upgrades";

/** How close the cursor must be to a thing on the map: in screen pixels, or in
 * tiles once they are bigger. */
const REACH_PX = 20;
const REACH_TILES = 4.5;
/** Those drawn larger than life can be pointed at from further. */
const SHIP_REACH = new Map([
  [UnitType.Warship, 7],
  [UnitType.TransportShip, 5.5],
]);
const ASIDE_PX = 18;
/** Land is everywhere: its owner shows only once the cursor rests. */
const REST_MS = 350;
const STIR_PX = 24;
const LOOK_MS = 60;
const HOVERED_TYPES = [...Structures.types, ...SHIP_REACH.keys()];
const KINDS = {
  bonus: "Resource",
  luxury: "Luxury",
  strategic: "Strategic resource",
};
const MOODS: Record<Relation, readonly [string, string]> = {
  [Relation.Hostile]: ["Hostile to you", "text-bad"],
  [Relation.Distrustful]: ["Wary of you", "text-warn"],
  [Relation.Neutral]: ["Neutral", "text-paper-dim"],
  [Relation.Friendly]: ["Well disposed", "text-good"],
};

interface Under {
  owner: PlayerView | null;
  unit: UnitView | null;
  scout: Scout | null;
  feature: Feature | null;
}

/** Where two players stand, in a few words and a color. */
export function relation(
  me: PlayerView | null,
  other: PlayerView,
  mood: Relation | null,
): readonly [string, string] {
  if (me === null || me === other) return ["", ""];
  if (me.isOnSameTeam(other)) return ["Teammate", "text-good"];
  if (me.isAlliedWith(other)) return ["Allied", "text-good"];
  const fights = (p: PlayerView, q: PlayerView) =>
    p.outgoingAttacks().some((a) => a.targetID === q.smallID());
  if (fights(other, me)) return ["Attacking you", "text-bad"];
  if (fights(me, other)) return ["Under your attack", "text-warn"];
  if (other.isTraitor()) return ["Traitor", "text-bad"];
  if (me.hasEmbargo(other)) return ["Embargo", "text-warn"];
  if (mood !== null && other.type() === PlayerType.Nation) return MOODS[mood];
  return ["", ""];
}

/** What is under the cursor, beside it. */
@customElement("ef-hover-card")
export class HoverCard extends HudElement {
  @state() private under: Under | null = null;
  private pointer: { x: number; y: number } | null = null;
  private rest = { x: 0, y: 0, at: 0 };
  private looking: ReturnType<typeof setTimeout> | undefined;
  private resting: ReturnType<typeof setTimeout> | undefined;
  private readonly moods = new Map<number, { at: number; mood: Relation }>();

  protected start(): void {
    this.keep(
      on(window, "pointermove", (e) => {
        const overMap =
          e.pointerType !== "touch" &&
          e.buttons === 0 &&
          (e.target as Element | null)?.id === "game-input-overlay";
        this.moveTo(overMap ? { x: e.clientX, y: e.clientY } : null);
      }),
      on(window, "pointerdown", () => this.moveTo(null)),
      () => {
        clearTimeout(this.looking);
        clearTimeout(this.resting);
      },
    );
  }

  private moveTo(to: { x: number; y: number } | null): void {
    this.pointer = to;
    if (to === null) {
      this.under = null;
      return;
    }
    const { rest } = this;
    if (Math.hypot(to.x - rest.x, to.y - rest.y) > STIR_PX) {
      this.rest = { ...to, at: performance.now() };
      clearTimeout(this.resting);
      this.resting = setTimeout(() => this.look(), REST_MS + 10);
    }
    this.place();
    this.looking ??= setTimeout(() => {
      this.looking = undefined;
      this.look();
    }, LOOK_MS);
  }

  private place(): void {
    const box = this.querySelector<HTMLElement>(".hud-hover");
    if (box === null || this.pointer === null) return;
    beside(box, this.pointer.x, this.pointer.y, ASIDE_PX);
  }

  updated(): void {
    this.place();
  }

  tick(): void {
    this.look();
  }

  private look(): void {
    this.under = this.find();
    const owner = this.under?.owner;
    if (owner !== null && owner !== undefined) this.askMood(owner);
    this.requestUpdate();
  }

  private find(): Under | null {
    const { pointer, game } = this;
    const { uiState } = this.context;
    const scout = pointer && uiState.scoutAt?.(pointer.x, pointer.y, 20);
    if (
      pointer === null ||
      uiState.aiming ||
      typeof scout === "number" ||
      uiState.ghostStructure !== null
    ) {
      return null;
    }
    const { transform, seen } = this.context.stage;
    const cell = transform.screenToWorldCoordinates(pointer.x, pointer.y);
    if (!game.isValidCoord(cell.x, cell.y)) return null;
    if (seen(cell.x, cell.y) < 0.5) return null;
    const tile = game.ref(cell.x, cell.y);
    const owner = game.owner(tile);
    const found: Under = {
      owner: owner.isPlayer() ? (owner as PlayerView) : null,
      unit: null,
      scout: this.scoutNear(pointer),
      feature: null,
    };
    if (found.scout !== null) {
      const theirs = game.playerBySmallID(found.scout.player);
      found.owner = theirs.isPlayer() ? (theirs as PlayerView) : null;
      return found;
    }
    found.unit = this.unitNear(tile, pointer);
    if (found.unit !== null) found.owner = found.unit.owner();
    else found.feature = this.featureNear(pointer);
    if (found.unit === null && found.owner === this.me) found.owner = null;
    const thing = found.unit !== null || found.feature !== null;
    const rested = performance.now() - this.rest.at >= REST_MS;
    return thing || (found.owner !== null && rested) ? found : null;
  }

  private distance(tile: TileRef, p: { x: number; y: number }): number {
    const at = this.context.stage.transform.worldToScreenCoordinates(
      new Cell(this.game.x(tile) + 0.5, this.game.y(tile) + 0.5),
    );
    return Math.hypot(at.x - p.x, at.y - p.y);
  }

  /** Someone else's scout in sight; our own say what they do (ScoutAim). */
  private scoutNear(p: { x: number; y: number }): Scout | null {
    const { me } = this;
    return scoutNear(this.context, p, this.reach(p), (s) => {
      if (s.player === me?.smallID() || (s.task?.hides ?? null) !== null)
        return false;
      const { x, y } = placeOf(this.context, s);
      return this.context.stage.seen(Math.floor(x), Math.floor(y)) >= 0.5;
    });
  }

  private reach(p: { x: number; y: number }, tiles = REACH_TILES): number {
    const { transform } = this.context.stage;
    const a = transform.screenToWorldCoordinates(p.x, p.y);
    const at = (x: number) =>
      transform.worldToScreenCoordinates(new Cell(x, a.y)).x;
    return Math.max(REACH_PX, (at(a.x + 1) - at(a.x)) * tiles);
  }

  private unitNear(
    tile: TileRef,
    p: { x: number; y: number },
  ): UnitView | null {
    let best: UnitView | null = null;
    // Of how far each kind reaches, the smallest share.
    let least = 1;
    for (const { unit } of this.game.nearbyUnits(tile, 24, HOVERED_TYPES)) {
      const ship = SHIP_REACH.get(unit.type());
      if (ship !== undefined && !this.sees(unit.tile())) continue;
      const d = this.distance(unit.tile(), p) / this.reach(p, ship);
      if (d < least) {
        least = d;
        best = unit;
      }
    }
    return best;
  }

  private sees(tile: TileRef): boolean {
    const { game } = this;
    return this.context.stage.seen(game.x(tile), game.y(tile)) >= 0.5;
  }

  private featureNear(p: { x: number; y: number }): Feature | null {
    let best: Feature | null = null;
    let least = this.reach(p);
    for (const f of this.game.epoch.features.values()) {
      if (!this.game.epoch.shows(f)) continue;
      const d = this.distance(f.tile, p);
      if (d < least) {
        least = d;
        best = f;
      }
    }
    return best;
  }

  private askMood(p: PlayerView): void {
    const { me } = this;
    if (me === null || p === me || p.type() !== PlayerType.Nation) return;
    const now = performance.now();
    const known = this.moods.get(p.smallID());
    if (known !== undefined && now - known.at < 2000) return;
    const mood = known?.mood ?? Relation.Neutral;
    this.moods.set(p.smallID(), { at: now, mood });
    p.profile()
      .then(({ relations }) =>
        this.moods.set(p.smallID(), {
          at: now,
          mood: relations[me.smallID()] ?? Relation.Neutral,
        }),
      )
      .catch((e: unknown) => console.warn(e));
  }

  render() {
    if (this.under === null || this.game.inSpawnPhase()) return nothing;
    const { unit, scout, feature, owner } = this.under;
    const thing = scout ?? unit ?? feature;
    return html`<section class="panel hud-hover" aria-live="off">
      ${
        scout !== null
          ? this.scout(scout)
          : unit?.type() === UnitType.Warship
            ? this.warship(unit)
            : unit?.type() === UnitType.TransportShip
              ? this.boat(unit)
              : unit !== null
                ? this.building(unit)
                : feature !== null
                  ? this.feature(feature)
                  : nothing
      }
      ${
        owner === null
          ? nothing
          : html`${
              thing !== null ? html`<div class="hairline my-2"></div>` : nothing
            }${this.player(owner)}`
      }
    </section>`;
  }

  private player(p: PlayerView): TemplateResult {
    const civ = civOf(p);
    const tribe = isTribe(p);
    const [words, tone] = relation(
      this.me,
      p,
      this.moods.get(p.smallID())?.mood ?? null,
    );
    const army = armyOf(this.game, p);
    const science = p.epoch()?.science;
    return html`
      <div class="flex items-center gap-2.5">
        ${emblem(p, "md")}
        <div class="min-w-0 flex-1 leading-tight">
          <div class="truncate font-title text-lg leading-tight">
            ${p.displayName()}
          </div>
          <div class="truncate text-[0.8rem] text-paper-dim">
            ${
              tribe || civ === null
                ? "Tribe"
                : html`${ageTitle(p.age())},
                  ${pathDef(civ.path).name.toLowerCase()} path`
            }
          </div>
        </div>
      </div>
      <div class="mt-2 flex items-center gap-1.5">
        ${icon("person", "size-4 text-troops")}
        <span
          ><b>${renderTroops(army.home)}</b
          ><span class="text-sm text-paper-dim">
            / ${renderTroops(army.max)}</span
          ></span
        >
        ${
          army.away > 0
            ? html`<span class="ml-auto flex items-center gap-1 pl-3 text-sm"
                >${icon("crossed-swords", "size-3.5 text-troops")}${renderTroops(
                  army.away,
                )}</span
              >`
            : nothing
        }
      </div>
      <div class="hud-cap text-troops">${armyBar(army)}</div>
      <div class="mt-2 flex items-center gap-4">
        <span class="flex items-center gap-1.5"
          >${icon("two-coins", "size-4 text-gold")}<b
            >${renderNumber(p.gold())}</b
          ></span
        >
        ${
          science === undefined
            ? nothing
            : html`<span class="flex items-center gap-1.5"
                >${icon("erlenmeyer", "size-4 text-science")}<b
                  >+${science}</b
                ></span
              >`
        }
        ${
          words === ""
            ? nothing
            : html`<span class="ml-auto truncate text-sm font-bold ${tone}"
                >${words}</span
              >`
        }
      </div>
    `;
  }

  private heading(
    glyph: string,
    color: string,
    title: string,
    kind: string,
  ): TemplateResult {
    return html`<div class="flex items-center gap-2.5">
      <span class="seal size-9" style="color:${color}"
        >${icon(glyph, "size-5.5")}</span
      >
      <div class="min-w-0 leading-tight">
        <div class="truncate font-title text-lg leading-tight">${title}</div>
        <div class="text-[0.8rem] text-paper-dim">${kind}</div>
      </div>
    </div>`;
  }

  private lines(lines: readonly string[]): TemplateResult {
    return html`<div class="mt-1.5 text-sm leading-snug">
      ${lines.map((l) => html`<div>${l}</div>`)}
    </div>`;
  }

  private feature(f: Feature): TemplateResult {
    if (f.kind === "village") {
      return html`${this.heading("three-huts", "#e6d5ae", f.name || "Village", "Village")}
      ${this.lines(["A gift for whoever reaches it first"])}`;
    }
    if (f.kind === "landmark") {
      const def = landmarkDef(f.what as LandmarkId);
      return html`${this.heading(def.icon, "#dcc08a", f.name, "Natural wonder")}
      ${this.lines(describeMods(def.mods))}`;
    }
    const def = resourceDef(f.what as ResourceId);
    const tech = def.revealedBy;
    return html`${this.heading(
      def.icon,
      def.color,
      def.name,
      tech === undefined
        ? KINDS[def.kind]
        : `${KINDS[def.kind]}, ${techDef(tech as TechId).name}`,
    )}
    ${this.lines(describeMods(def.mods))}`;
  }

  private scout(s: Scout): TemplateResult {
    const owner = this.game.playerBySmallID(s.player) as PlayerView;
    const thief = spies(owner) && this.me?.isFriendly(owner) !== true;
    return html`${this.heading(
      thief ? "spy" : "spyglass",
      "#f1e8d6",
      "Scout",
      s.task?.job === "guard" ? "On guard" : "Exploring",
    )}
    ${this.lines([
      s.task?.job === "guard"
        ? "Catches scouts who come to steal here"
        : thief
          ? "Can steal, or switch buildings off. A scout of yours on guard catches it"
          : "Learns from every country it visits. It does no harm",
    ])}`;
  }

  private boat(unit: UnitView): TemplateResult {
    const [words, tone] = this.bound(unit);
    return html`${this.heading("trireme", "#f1e8d6", "Boat", "Carries troops")}
      <div class="mt-2 flex items-center gap-1.5">
        ${icon("person", "size-4 text-troops")}
        <b>${renderTroops(unit.troops())}</b> aboard
        ${
          words === ""
            ? nothing
            : html`<span class="ml-auto truncate pl-3 text-sm font-bold ${tone}"
                >${words}</span
              >`
        }
      </div>`;
  }

  /** Where a boat is headed, if we can see that shore. */
  private bound(unit: UnitView): readonly [string, string] {
    const { me } = this;
    if (unit.transportShipState().isRetreating)
      return ["Turning back", "text-paper-dim"];
    const to = unit.targetTile();
    if (to === undefined) return ["", ""];
    const land = this.game.owner(to);
    if (land === me) {
      return [
        "To your land",
        unit.owner() === me ? "text-paper-dim" : "text-bad",
      ];
    }
    if (!this.sees(to)) return ["", ""];
    return land.isPlayer()
      ? [`To ${(land as PlayerView).displayName()}`, "text-paper-dim"]
      : ["To free land", "text-paper-dim"];
  }

  private warship(unit: UnitView): TemplateResult {
    const owner = unit.owner();
    const look = owner.building(UnitType.Warship);
    const config = this.game.config();
    const rank = unit.veterancy();
    const most = maxHealthWithVeterancy(
      config.unitInfo(UnitType.Warship).maxHealth ?? 1000,
      rank,
      config.warshipVeterancyHealthBonus(),
    );
    const health = Math.min(1, unit.health() / most);
    const tone = health > 0.6 ? "bg-good" : health > 0.3 ? "bg-warn" : "bg-bad";
    return html`${this.heading(
      look.icon,
      "#f1e8d6",
      look.name,
      rank > 0 ? `Warship, rank ${rank}` : "Warship",
    )}
    ${this.lines([
      owner === this.me
        ? look.does
        : "Sinks boats and warships, and captures trade",
    ])}
    ${
      unit.isUnderConstruction()
        ? this.progress(unit)
        : html`<div class="mt-2 flex items-center gap-2 text-sm">
            <span class="meter flex-1"
              ><i class=${tone} style="width:${Math.round(health * 100)}%"></i
            ></span>
            ${Math.ceil(health * 100)}% health
          </div>`
    }`;
  }

  private building(unit: UnitView): TemplateResult {
    const type = unit.type();
    const owner = unit.owner();
    const { stage } = this.context;
    if (type === UnitType.Wonder) {
      const def = WONDERS[unit.variant() ?? 0] as WonderDef;
      return html`${this.heading(def.icon, "#dcc08a", def.name, "Wonder")}
      ${this.lines(
        [...describeMods(def.mods), def.effect ?? ""].filter((l) => l !== ""),
      )}
      ${this.progress(unit)}`;
    }
    const look = owner.building(type);
    const level = unit.level();
    const adjacent = this.game.epoch.own?.adjacency[unit.id()] ?? 0;
    const y = income(owner, type, level, adjacent);
    const makes =
      owner !== this.me
        ? []
        : [
            y.science > 0 ? `+${small(y.science)} science per second` : "",
            y.gold > 0 ? `+${renderNumber(y.gold)} gold per second` : "",
          ].filter((l) => l !== "");
    return html`${this.heading(
      look.icon,
      "#f1e8d6",
      look.name,
      `Level ${level}`,
    )}
    ${this.lines(makes.length > 0 ? makes : [look.does])}
    ${
      owner === this.me && !unit.isUnderConstruction()
        ? html`${gainRows(
            tradeGains(this.game, owner, type, unit.tile(), stage.seen),
          )}${this.next(unit)}`
        : nothing
    }
    ${this.progress(unit)}`;
  }

  /** What one more level would add. */
  private next(unit: UnitView): TemplateResult | typeof nothing {
    const { upgradable } = this.game.unitInfo(unit.type());
    const gains = upgradable ? upgradeGains(this.game, unit) : [];
    if (gains.length === 0) return nothing;
    return html`<div class="mt-2 border-t border-brass/25 pt-1.5 text-sm">
      <div class="text-paper-dim">Level ${unit.level() + 1} adds</div>
      ${gains.map((l) => html`<div class="leading-snug text-good">${l}</div>`)}
    </div>`;
  }

  private progress(unit: UnitView): TemplateResult | typeof nothing {
    const { constructionStartTick: from } = unit.state;
    const total =
      unit.state.buildTicks ??
      this.game.unitInfo(unit.type()).constructionDuration ??
      0;
    if (!unit.isUnderConstruction() || from === null || total === 0) {
      return nothing;
    }
    const done = Math.min(1, (this.game.ticks() - from) / total);
    return html`<div class="mt-2 flex items-center gap-2 text-sm">
      <span class="meter flex-1"
        ><i class="bg-age" style="width:${Math.round(done * 100)}%"></i
      ></span>
      ${wait(((1 - done) * total) / 10)}
    </div>`;
  }
}
