import { wonderDef } from "@openfront/engine-api/epoch/Wonders";
import {
  type PlayerActions,
  PlayerType,
  Relation,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import {
  alliesTeach,
  BASE_SCIENCE,
  CITY_SCIENCE,
} from "@openfront/engine-lib/epoch/Rules";
import { renderNumber, renderTroops } from "@openfront/engine-lib/Format";
import { html, nothing, type TemplateResult } from "lit";
import { customElement, state } from "lit/decorators.js";
import {
  CloseViewEvent,
  DoDonateGoldEvent,
  DoDonateTroopsEvent,
  ShowPlayerPanelEvent,
} from "../InputHandler";
import { GoToPlayerEvent } from "../TransformHandler";
import {
  SendAllianceExtensionIntentEvent,
  SendAllianceRequestIntentEvent,
  SendBreakAllianceIntentEvent,
  SendDonateGoldIntentEvent,
  SendDonateTroopsIntentEvent,
  SendEmbargoIntentEvent,
  SendTargetPlayerIntentEvent,
} from "../Transport";
import { ageTitle } from "../ui/ageTitle";
import { icon } from "../ui/Icon";
import type { PlayerView } from "../view";
import { OpenDiplomacyEvent, PickEmojiEvent } from "./events";
import {
  civOf,
  emblem,
  isTribe,
  landShare,
  nameOf,
  share,
  small,
  subtitle,
  wait,
} from "./format";
import { relation } from "./HoverCard";
import { HudElement } from "./HudElement";
import { tip } from "./Tooltip";

/** One player, up close: where you stand, what you can offer or demand. */
@customElement("ef-diplomacy")
export class Diplomacy extends HudElement {
  @state() private other: PlayerView | null = null;
  @state() private actions: PlayerActions | null = null;
  @state() private mood: Relation | null = null;
  @state() private sure = false;
  @state() private giving: "gold" | "troops" | null = null;
  @state() private percent = 25;
  private askedAt = -Infinity;

  protected start(): void {
    this.listen(OpenDiplomacyEvent, (e) => {
      this.show(e.player);
      if (e.give) this.giving = "gold";
    });
    this.listen(ShowPlayerPanelEvent, (e) => {
      const p = e.x === null ? null : this.playerAt(e.x, e.y ?? 0);
      if (p === null || p === this.other) this.close();
      else this.show(p);
    });
    this.listen(CloseViewEvent, () => this.close());
    this.listen(DoDonateGoldEvent, (e) => {
      const p = this.playerAt(e.x, e.y);
      if (p === null || this.me?.isFriendly(p) !== true) return;
      this.show(p);
      this.giving = "gold";
    });
    this.listen(DoDonateTroopsEvent, (e) => {
      const { me } = this;
      const p = this.playerAt(e.x, e.y);
      if (me === null || p === null || !me.isFriendly(p)) return;
      const troops = Math.floor(me.troops() * this.context.uiState.attackRatio);
      this.emit(new SendDonateTroopsIntentEvent(p, troops));
    });
  }

  private playerAt(x: number, y: number): PlayerView | null {
    const cell = this.context.stage.transform.screenToWorldCoordinates(x, y);
    if (!this.game.isValidCoord(cell.x, cell.y)) return null;
    const owner = this.game.owner(this.game.ref(cell.x, cell.y));
    return owner.isPlayer() && owner !== this.me ? (owner as PlayerView) : null;
  }

  private show(p: PlayerView): void {
    this.emit(new CloseViewEvent());
    this.other = p;
    this.actions = this.mood = this.giving = null;
    this.sure = false;
    this.askedAt = -Infinity;
    this.tick();
  }

  private close(): void {
    this.other = null;
  }

  tick(): void {
    const { me, other } = this;
    if (other === null) return;
    const now = performance.now();
    if (me !== null && now - this.askedAt > 500) {
      this.askedAt = now;
      this.ask(me, other);
    }
    super.tick();
  }

  private ask(me: PlayerView, other: PlayerView): void {
    const at = other.nameLocation();
    if (at === undefined) return;
    // The name can hang over someone else's enclave: only ask about their land.
    const tile = this.game.ref(Math.floor(at.x), Math.floor(at.y));
    if (this.game.owner(tile) === other) {
      me.actions(tile, null)
        .then((a) => {
          if (this.other === other) this.actions = a;
        })
        .catch((e: unknown) => console.warn(e));
    }
    if (other.type() === PlayerType.Nation) {
      other
        .profile()
        .then(({ relations }) => {
          if (this.other === other) {
            this.mood = relations[me.smallID()] ?? Relation.Neutral;
          }
        })
        .catch((e: unknown) => console.warn(e));
    }
  }

  render() {
    const { me, other } = this;
    if (other === null) return nothing;
    const [words, tone] = relation(me, other, this.mood);
    return html`<section
      class="hud-side panel scroll-thin animate-rise"
      aria-label="Diplomacy with ${nameOf(other)}"
    >
      <header class="flex items-start gap-3">
        ${emblem(other, "lg")}
        <div class="min-w-0 flex-1">
          <h2 class="panel-title truncate">${nameOf(other)}</h2>
          <div class="truncate text-sm text-paper-dim">${subtitle(other)}</div>
          ${
            words === ""
              ? nothing
              : html`<div class="text-sm font-bold ${tone}">${words}</div>`
          }
        </div>
        <button
          class="btn btn-quiet btn-icon"
          aria-label="Look at ${nameOf(other)}"
          data-tip="Look at them"
          @click=${() => this.emit(new GoToPlayerEvent(other))}
        >
          ${icon("eye-target", "size-5")}
        </button>
        <button
          class="btn btn-quiet btn-icon"
          aria-label="Close"
          @click=${() => this.close()}
        >
          ${icon("cancel", "size-4")}
        </button>
      </header>
      ${
        me === null || !me.isAlive() || !other.isAlive()
          ? nothing
          : html`${this.alliance(me, other)} ${this.deeds(me, other)}
            ${this.gifts(me, other)}`
      }
      ${me === null ? nothing : this.compare(me, other)}
    </section>`;
  }

  /** What an ally of so many cities passes on; the printing press makes it stick. */
  private teaches(
    me: PlayerView,
    other: PlayerView,
    words: string,
  ): TemplateResult {
    if (!this.game.epoch.knows("printing_press")) {
      return html`<p class="mt-1.5 text-sm text-paper-dim">
        With the printing press, allies teach you science
      </p>`;
    }
    const found =
      BASE_SCIENCE + CITY_SCIENCE * other.totalUnitLevels(UnitType.City);
    const more =
      alliesTeach([found], me.epoch()?.wonders) *
      (1 + (me.epoch()?.mods.science ?? 0));
    return html`<p class="mt-1.5 flex items-center gap-1.5 text-sm">
      ${icon("erlenmeyer", "size-4 text-science")}${words}
      <b class="text-science">+${small(more)}</b> science per second
    </p>`;
  }

  private alliance(
    me: PlayerView,
    other: PlayerView,
  ): TemplateResult | typeof nothing {
    if (isTribe(other) || this.game.config().disableAlliances()) return nothing;
    const pact = me.alliances().find((a) => a.other === other.id());
    const info = this.actions?.interaction?.allianceInfo;
    if (pact === undefined) {
      const asked = me.isRequestingAllianceWith(other);
      return html`<button
          class="btn mt-3 w-full"
          ?disabled=${
            asked || this.actions?.interaction?.canSendAllianceRequest !== true
          }
          @click=${() => this.emit(new SendAllianceRequestIntentEvent(me, other))}
        >
          ${icon("shaking-hands", "size-5 text-good")}
          ${asked ? "Alliance offered" : "Offer an alliance"}
        </button>
        ${this.teaches(me, other, "Allies would teach you")}`;
    }
    const left = Math.max(0, pact.expiresAt - this.game.ticks());
    return html`<div class="mt-3">
      <div class="flex items-baseline justify-between text-sm">
        <span>Alliance ends in</span><b>${wait(left / 10)}</b>
      </div>
      ${this.teaches(me, other, "They teach you")}
      <div class="meter mt-1">
        <i
          class="bg-good"
          style="width:${(
            (left / Math.max(1, pact.expiresAt - pact.createdAt)) *
            100
          ).toFixed(1)}%"
        ></i>
      </div>
      <div class="mt-2 grid grid-cols-2 gap-2">
        <button
          class="btn"
          ?disabled=${info?.canExtend !== true}
          ${tip(() =>
            info?.myPlayerAgreedToExtend
              ? "You asked. Waiting for their answer"
              : info?.inExtensionWindow
                ? nothing
                : "In its last 30 seconds",
          )}
          @click=${() => this.emit(new SendAllianceExtensionIntentEvent(other))}
        >
          ${info?.myPlayerAgreedToExtend ? "Asked" : "Renew"}
        </button>
        <button
          class="btn btn-bad"
          ?disabled=${this.actions?.interaction?.canBreakAlliance !== true}
          ${tip(() =>
            other.isTraitor()
              ? nothing
              : `Marks you a traitor: half defense for ${this.game.config().traitorDuration() / 10} seconds`,
          )}
          @click=${() => {
            if (this.sure) {
              this.emit(new SendBreakAllianceIntentEvent(me, other));
            }
            this.sure = !this.sure;
          }}
        >
          ${this.sure ? "Break it?" : "Break"}
        </button>
      </div>
    </div>`;
  }

  private deeds(
    me: PlayerView,
    other: PlayerView,
  ): TemplateResult | typeof nothing {
    if (isTribe(other)) return nothing;
    const can = this.actions?.interaction;
    const banned = me.hasEmbargoAgainst(other);
    return html`<div class="mt-2 grid grid-cols-3 gap-2">
      <button
        class="btn"
        ?disabled=${can?.canTarget !== true}
        data-tip="Asks your allies to attack them"
        @click=${() => this.emit(new SendTargetPlayerIntentEvent(other.id()))}
      >
        ${icon("bullseye", "size-4")}Target
      </button>
      <button
        class="btn"
        ?disabled=${!banned && can?.canEmbargo !== true}
        data-tip=${
          banned
            ? "Lets trade ships through again"
            : "No trade ships between you"
        }
        @click=${() =>
          this.emit(
            new SendEmbargoIntentEvent(other, banned ? "stop" : "start"),
          )}
      >
        ${icon(banned ? "scales" : "padlock", "size-4")}${
          banned ? "Trade" : "Embargo"
        }
      </button>
      <button
        class="btn"
        ?disabled=${can?.canSendEmoji !== true}
        @click=${() => this.emit(new PickEmojiEvent(other))}
      >
        ${icon("conversation", "size-4")}Emoji
      </button>
    </div>`;
  }

  private gifts(
    me: PlayerView,
    other: PlayerView,
  ): TemplateResult | typeof nothing {
    if (!me.isFriendly(other)) return nothing;
    const can = this.actions?.interaction;
    const { giving } = this;
    const stock = giving === "gold" ? Number(me.gold()) : me.troops();
    const amount = Math.floor((stock * this.percent) / 100);
    const shown =
      giving === "gold" ? renderNumber(amount) : renderTroops(amount);
    const tab = (what: "gold" | "troops", label: string, glyph: string) =>
      html`<button
        class="btn flex-1 ${giving === what ? "!border-brass-light" : ""}"
        aria-pressed=${giving === what}
        @click=${() => (this.giving = giving === what ? null : what)}
      >
        ${icon(glyph, `size-4 ${what === "gold" ? "text-gold" : "text-troops"}`)}${label}
      </button>`;
    return html`<div class="mt-2 flex gap-2">
        ${tab("gold", "Give gold", "two-coins")}
        ${tab("troops", "Give troops", "person")}
      </div>
      ${
        giving === null
          ? nothing
          : html`<div class="mt-2 flex items-center gap-3">
              <input
                class="range min-w-0 flex-1"
                type="range"
                min="1"
                max="100"
                .value=${String(this.percent)}
                style="--fill:${this.percent}%"
                aria-label="How much to give"
                aria-valuetext=${shown}
                @input=${(e: Event) =>
                  (this.percent = Number((e.target as HTMLInputElement).value))}
              />
              <button
                class="btn btn-main w-28"
                ?disabled=${
                  amount <= 0 ||
                  (giving === "gold"
                    ? can?.canDonateGold
                    : can?.canDonateTroops) !== true
                }
                @click=${() => {
                  this.emit(
                    giving === "gold"
                      ? new SendDonateGoldIntentEvent(other, BigInt(amount))
                      : new SendDonateTroopsIntentEvent(other, amount),
                  );
                  this.giving = null;
                }}
              >
                Give ${shown}
              </button>
            </div>`
      }`;
  }

  private compare(me: PlayerView, other: PlayerView): TemplateResult {
    const civ = civOf(other);
    const line = (
      label: string,
      of: (p: PlayerView) => string | TemplateResult,
    ) =>
      html`<tr>
        <th>${label}</th>
        <td>${of(me)}</td>
        <td>${of(other)}</td>
      </tr>`;
    const wonders = (p: PlayerView) => p.epoch()?.wonders ?? [];
    return html`<table class="hud-compare mt-3">
      <thead>
        <tr>
          <th></th>
          <td>You</td>
          <td>Them</td>
        </tr>
      </thead>
      <tbody>
        ${line("Land", (p) => share(landShare(this.game, p)))}
        ${line("Troops", (p) => renderTroops(p.troops()))}
        ${line("Gold", (p) => renderNumber(p.gold()))}
        ${
          civ === null
            ? nothing
            : html`${line("Age", (p) => ageTitle(p.age(), true))}
              ${line("Technologies", (p) => String(p.epoch()?.techs ?? 0))}
              ${line("Wonders", (p) =>
                wonders(p).length === 0
                  ? "0"
                  : html`<span class="flex flex-wrap justify-end gap-1"
                      >${wonders(p).map(
                        (w) =>
                          html`<span data-tip=${wonderDef(w).name}
                            >${icon(
                              wonderDef(w).icon,
                              "size-5 text-brass-light",
                            )}</span
                          >`,
                      )}</span
                    >`,
              )}`
        }
      </tbody>
    </table>`;
  }
}
