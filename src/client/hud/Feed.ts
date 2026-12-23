import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  AllPlayers,
  getMessageCategory,
  MessageCategory,
  MessageType,
  type Tick,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import {
  type AttackUpdate,
  type DisplayMessageUpdate,
  GameUpdateType,
  type UnitIncomingUpdate,
} from "@openfront/engine-api/game/GameUpdates";
import { renderTroops } from "@openfront/engine-lib/Format";
import { html, nothing, type TemplateResult } from "lit";
import { customElement, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import {
  GoToPlayerEvent,
  GoToPositionEvent,
  GoToUnitEvent,
} from "../TransformHandler";
import {
  CancelAttackIntentEvent,
  CancelBoatIntentEvent,
  counterAttackTroops,
  SendAllianceExtensionIntentEvent,
  SendAllianceRejectIntentEvent,
  SendAllianceRequestIntentEvent,
  SendAttackIntentEvent,
} from "../Transport";
import { icon } from "../ui/Icon";
import { translateText } from "../Utils";
import type { PlayerView, UnitView } from "../view";
import { AsideEvent } from "./events";
import { emblem, isTribe, wait } from "./format";
import { HudElement } from "./HudElement";

type Tone = "plain" | "good" | "warn" | "bad";
interface Entry {
  key: string;
  icon: string;
  tone: Tone;
  text: string;
  count: number;
  until: number;
  look?: () => void;
}
interface Request {
  from: PlayerView;
  until: Tick;
}

const LASTS_MS = 9000;
const LASTS_LONG_MS = 18_000;
const TONES: Record<Tone, string> = {
  plain: "text-paper-dim",
  good: "text-good",
  warn: "text-warn",
  bad: "text-bad",
};
const LOOK: Partial<Record<MessageType, readonly [string, Tone]>> = {
  [MessageType.CONQUERED_PLAYER]: ["skull-crossed-bones", "good"],
  [MessageType.SAM_HIT]: ["radar-dish", "good"],
  [MessageType.SAM_MISS]: ["radar-dish", "warn"],
  [MessageType.CAPTURED_ENEMY_UNIT]: ["galley", "good"],
  [MessageType.UNIT_DESTROYED]: ["broken-shield", "bad"],
  [MessageType.ALLIANCE_ACCEPTED]: ["shaking-hands", "good"],
  [MessageType.ALLIANCE_BROKEN]: ["broken-shield", "bad"],
  [MessageType.DONATION_RECEIVED]: ["present", "good"],
  [MessageType.DONATION_SENT]: ["present", "plain"],
};
const BY_CATEGORY: Record<MessageCategory, readonly [string, Tone]> = {
  [MessageCategory.ATTACK]: ["crossed-swords", "plain"],
  [MessageCategory.NUKE]: ["nuclear-bomb", "bad"],
  [MessageCategory.ALLIANCE]: ["shaking-hands", "plain"],
  [MessageCategory.TRADE]: ["two-coins", "plain"],
  [MessageCategory.CHAT]: ["conversation", "plain"],
};
const INCOMING: Partial<Record<UnitType, string>> = {
  [UnitType.TransportShip]: "Landing from",
  [UnitType.Bomber]: "Air strike from",
  [UnitType.AtomBomb]: "Atom bomb from",
  [UnitType.HydrogenBomb]: "Hydrogen bomb from",
  [UnitType.MIRV]: "Guided warheads from",
};

/** What is happening to the player, newest lowest, by the build bar. */
@customElement("ef-feed")
export class Feed extends HudElement {
  @state() private entries: Entry[] = [];
  private requests: Request[] = [];
  private readonly renewals = new Set<number>();
  /** Boats and missiles on their way to the player. */
  private incoming: number[] = [];

  protected start(): void {
    this.listen(AsideEvent, (e) =>
      this.say({
        key: `aside:${e.text}`,
        icon: e.icon,
        tone: "plain",
        text: e.text,
        look: () => this.at(e.tile),
      }),
    );
  }

  /** Every tick: updates only last one. The drawing follows the HUD's pace. */
  collect(): void {
    const { me, game } = this;
    const updates = game.updatesSinceLastTick();
    if (me === null || updates === null) return;
    const mine = me.smallID();
    const player = (id: number) => game.playerBySmallID(id) as PlayerView;

    for (const m of updates[GameUpdateType.DisplayEvent]) {
      if (m.playerID === null || m.playerID === mine) this.message(m);
    }
    for (const u of updates[GameUpdateType.UnitIncoming]) {
      if (u.playerID === mine) this.warn(u);
    }
    for (const r of updates[GameUpdateType.AllianceRequest]) {
      if (r.recipientID !== mine) continue;
      const from = player(r.requestorID);
      this.requests = this.requests.filter((q) => q.from !== from);
      this.requests.push({
        from,
        until: r.createdAt + game.config().allianceRequestDuration(),
      });
    }
    for (const { request, accepted } of updates[
      GameUpdateType.AllianceRequestReply
    ]) {
      if (request.recipientID === mine) {
        const from = player(request.requestorID);
        this.requests = this.requests.filter((q) => q.from !== from);
      } else if (request.requestorID === mine) {
        const other = player(request.recipientID);
        this.say({
          key: `reply:${other.smallID()}`,
          icon: "shaking-hands",
          tone: accepted ? "good" : "warn",
          text: `${other.displayName()} ${accepted ? "joined you in an alliance" : "turned down your alliance"}`,
          look: this.toPlayer(other),
        });
      }
    }
    for (const b of updates[GameUpdateType.BrokeAlliance]) {
      if (b.traitorID !== mine && b.betrayedID !== mine) continue;
      const other = player(b.traitorID === mine ? b.betrayedID : b.traitorID);
      this.say(
        {
          key: `broke:${other.smallID()}`,
          icon: "broken-shield",
          tone: "bad",
          text:
            b.betrayedID === mine
              ? `${other.displayName()} broke your alliance`
              : me.isTraitor()
                ? `You broke your alliance with ${other.displayName()}. Traitors defend at half strength for ${game.config().traitorDuration() / 10} s`
                : `You broke your alliance with ${other.displayName()}`,
          look: this.toPlayer(other),
        },
        LASTS_LONG_MS,
      );
    }
    for (const x of updates[GameUpdateType.AllianceExpired]) {
      if (x.player1ID !== mine && x.player2ID !== mine) continue;
      const other = player(x.player1ID === mine ? x.player2ID : x.player1ID);
      this.say({
        key: `expired:${other.smallID()}`,
        icon: "hourglass",
        tone: "warn",
        text: `Your alliance with ${other.displayName()} ended`,
        look: this.toPlayer(other),
      });
    }
    for (const t of updates[GameUpdateType.TargetPlayer]) {
      const from = player(t.playerID);
      if (t.playerID === mine || !me.isFriendly(from)) continue;
      if (t.targetID === mine) continue;
      const target = player(t.targetID);
      this.say({
        key: `target:${t.playerID}:${t.targetID}`,
        icon: "bullseye",
        tone: "warn",
        text: `${from.displayName()} asks you to attack ${target.displayName()}`,
        look: this.toPlayer(target),
      });
    }
    for (const { emoji } of updates[GameUpdateType.Emoji]) {
      if (emoji.senderID === mine) continue;
      if (emoji.recipientID !== mine && emoji.recipientID !== AllPlayers) {
        continue;
      }
      const from = player(emoji.senderID);
      this.say({
        key: `emoji:${emoji.senderID}:${emoji.message}`,
        icon: "conversation",
        tone: "plain",
        text: `${from.displayName()} ${emoji.message}`,
        look: this.toPlayer(from),
      });
    }
  }

  private toPlayer(p: PlayerView): () => void {
    return () => this.emit(new GoToPlayerEvent(p));
  }

  private message(m: DisplayMessageUpdate): void {
    // The renewal has its own row, with a button.
    if (m.message === "events_display.wants_to_renew_alliance") return;
    const params = { ...m.params };
    for (const k in params) {
      const v = params[k];
      if (typeof v === "string" && v.startsWith("unit_type.")) {
        params[k] = translateText(v).toLowerCase();
      }
    }
    const [glyph, tone] =
      LOOK[m.messageType] ?? BY_CATEGORY[getMessageCategory(m.messageType)];
    const { unitID, focusPlayerID } = m;
    const look =
      unitID !== undefined
        ? () => {
            const unit = this.game.unit(unitID);
            if (unit !== undefined) this.emit(new GoToUnitEvent(unit));
          }
        : focusPlayerID !== undefined
          ? this.toPlayer(
              this.game.playerBySmallID(focusPlayerID) as PlayerView,
            )
          : undefined;
    this.say({
      key: `${m.message}:${params.name ?? ""}`,
      icon: glyph,
      tone,
      text: translateText(m.message, params),
      look,
    });
  }

  private warn(u: UnitIncomingUpdate): void {
    if (!this.incoming.includes(u.unitID)) this.incoming.push(u.unitID);
  }

  private say(e: Omit<Entry, "count" | "until">, lasts = LASTS_MS): void {
    const now = performance.now();
    const same = this.entries.find((o) => o.key === e.key && o.until > now);
    this.entries = [
      ...this.entries.filter((o) => o !== same && o.until > now),
      { ...e, count: (same?.count ?? 0) + 1, until: now + lasts },
    ].slice(-6);
  }

  tick(): void {
    const now = performance.now();
    if (this.entries.some((e) => e.until <= now)) {
      this.entries = this.entries.filter((e) => e.until > now);
    }
    const tick = this.game.ticks();
    this.requests = this.requests.filter(
      (r) =>
        r.until > tick &&
        r.from.isAlive() &&
        this.me?.isAlliedWith(r.from) === false,
    );
    this.incoming = this.incoming.filter(
      (id) => this.game.unit(id)?.isActive() === true,
    );
    super.tick();
  }

  render() {
    const { me } = this;
    if (me === null) return nothing;
    return html`
      <div class="hud-rows" role="log" aria-live="polite" aria-label="Events">
        ${repeat(
          this.entries,
          (e) => e.key,
          (e) => this.entry(e),
        )}
      </div>
      ${
        me.isAlive()
          ? html`<div class="hud-rows">
                ${repeat(
                  this.requests,
                  (r) => r.from.smallID(),
                  (r) => this.request(me, r),
                )}
                ${this.endings(me)}
              </div>
              <div class="hud-rows" aria-label="Fighting">
                ${this.fights(me)}
              </div>`
          : nothing
      }
    `;
  }

  private entry(e: Entry): TemplateResult {
    const body = html`${icon(e.icon, `size-4 ${TONES[e.tone]}`)}
      <span class="min-w-0 flex-1"
        >${e.text}${
          e.count > 1
            ? html` <b class="text-paper-dim">× ${e.count}</b>`
            : nothing
        }</span
      >`;
    return e.look === undefined
      ? html`<div class="hud-row animate-rise">${body}</div>`
      : html`<button class="hud-row animate-rise" @click=${e.look}>
          ${body}
        </button>`;
  }

  private request(me: PlayerView, r: Request): TemplateResult {
    const left = (r.until - this.game.ticks()) / 10;
    const done = () => {
      this.requests = this.requests.filter((q) => q !== r);
      this.requestUpdate();
    };
    return html`<div class="hud-row hud-ask animate-rise">
      <button
        class="flex min-w-0 flex-1 items-center gap-2 text-left"
        @click=${this.toPlayer(r.from)}
      >
        ${emblem(r.from, "xs")}
        <span class="min-w-0"
          ><b>${r.from.displayName()}</b> offers an alliance
          <span class="text-paper-dim">${wait(left)}</span></span
        >
      </button>
      <button
        class="hud-act text-good"
        aria-label="Accept"
        data-tip="Accept"
        @click=${() => {
          this.emit(new SendAllianceRequestIntentEvent(me, r.from));
          done();
        }}
      >
        ${icon("check-mark", "size-4")}
      </button>
      <button
        class="hud-act text-bad"
        aria-label="Turn down"
        data-tip="Turn down"
        @click=${() => {
          this.emit(new SendAllianceRejectIntentEvent(r.from));
          done();
        }}
      >
        ${icon("cancel", "size-3.5")}
      </button>
    </div>`;
  }

  /** Alliances about to run out. */
  private endings(me: PlayerView): TemplateResult[] {
    const now = this.game.ticks();
    const window = this.game.config().allianceExtensionPromptOffset();
    return me
      .alliances()
      .filter((a) => a.expiresAt > now && a.expiresAt - now <= window)
      .map((a) => {
        const other = this.game.player(a.other);
        const asked = this.renewals.has(a.id);
        return html`<div class="hud-row hud-ask animate-rise">
          <span class="flex min-w-0 flex-1 items-center gap-2">
            ${emblem(other, "xs")}
            <span class="min-w-0"
              >Alliance with <b>${other.displayName()}</b>
              <span class="text-warn">${wait((a.expiresAt - now) / 10)}</span>
            </span>
          </span>
          <button
            class="hud-act !w-auto px-2.5 font-bold"
            ?disabled=${asked}
            @click=${() => {
              this.renewals.add(a.id);
              this.emit(new SendAllianceExtensionIntentEvent(other));
              this.requestUpdate();
            }}
          >
            ${asked ? "Asked" : "Renew"}
          </button>
        </div>`;
      });
  }

  // ---- Fighting ----

  private fights(me: PlayerView): TemplateResult[] {
    const rows: TemplateResult[] = [];
    const largest = (a: AttackUpdate, b: AttackUpdate) => b.troops - a.troops;
    const against = me
      .incomingAttacks()
      .filter((a) => !a.retreating)
      .sort(largest);
    for (const a of against.slice(0, 4)) rows.push(this.attacked(me, a));
    // Three boats from one rival are one landing.
    const waves = new Map<string, UnitView[]>();
    for (const id of this.incoming) {
      // It can land or be shot down between a tick and this drawing.
      const unit = this.game.unit(id);
      if (unit === undefined) continue;
      const key = `${unit.type()}:${unit.owner().smallID()}`;
      waves.set(key, [...(waves.get(key) ?? []), unit]);
    }
    for (const units of [...waves.values()].slice(0, 4)) {
      rows.push(this.landing(units));
    }
    for (const a of [...me.outgoingAttacks()].sort(largest).slice(0, 5)) {
      rows.push(this.attacking(a));
    }
    for (const boat of me.units(UnitType.TransportShip).slice(0, 4)) {
      rows.push(this.boat(boat));
    }
    return rows;
  }

  private at(tile: TileRef): void {
    this.emit(new GoToPositionEvent(this.game.x(tile), this.game.y(tile)));
  }

  private lookAtAttack(a: AttackUpdate, other: PlayerView | null): void {
    this.me
      ?.attackClusteredPositions(a.id)
      .then((list) => {
        const at = list[0]?.positions[0];
        if (at !== undefined) this.emit(new GoToPositionEvent(at.x, at.y));
        else if (other !== null) this.emit(new GoToPlayerEvent(other));
      })
      .catch((e: unknown) => console.warn(e));
  }

  private attacked(me: PlayerView, a: AttackUpdate): TemplateResult {
    const foe = this.game.playerBySmallID(a.attackerID) as PlayerView;
    return html`<div class="hud-row ${isTribe(foe) ? "" : "hud-danger"}">
      <button
        class="flex min-w-0 flex-1 items-center gap-2 text-left"
        aria-label="Look at the attack from ${foe.displayName()}"
        @click=${() => this.lookAtAttack(a, foe)}
      >
        ${icon("crossed-swords", "size-4 text-bad")}
        <span class="min-w-0 flex-1 truncate">${foe.displayName()}</span>
        <b>${renderTroops(a.troops)}</b>
      </button>
      <button
        class="hud-act"
        aria-label="Counterattack ${foe.displayName()}"
        data-tip="Counterattack"
        @click=${() =>
          this.emit(
            new SendAttackIntentEvent(
              foe.id(),
              counterAttackTroops(
                a.troops,
                me.troops() * this.context.uiState.attackRatio,
              ),
            ),
          )}
      >
        ${icon("sword-brandish", "size-4")}
      </button>
    </div>`;
  }

  private landing(units: UnitView[]): TemplateResult {
    const [first] = units;
    const from = first.owner().displayName();
    const boats = first.type() === UnitType.TransportShip;
    const troops = units.reduce((sum, u) => sum + u.troops(), 0);
    return html`<button
      class="hud-row hud-danger"
      @click=${() => this.emit(new GoToUnitEvent(first))}
    >
      ${icon(boats ? "galley" : "nuclear-bomb", "size-4 text-bad")}
      <span class="min-w-0 flex-1 truncate"
        >${INCOMING[first.type()] ?? "Missile from"} ${from}</span
      >
      ${
        units.length > 1
          ? html`<span class="text-paper-dim">× ${units.length}</span>`
          : nothing
      }
      ${boats ? html`<b>${renderTroops(troops)}</b>` : nothing}
    </button>`;
  }

  private attacking(a: AttackUpdate): TemplateResult {
    const target = this.game.playerBySmallID(a.targetID);
    const foe = target.isPlayer() ? (target as PlayerView) : null;
    return this.mine({
      glyph: "plain-arrow",
      name: foe?.displayName() ?? "Wilderness",
      troops: a.troops,
      leaving: a.retreating,
      look: () => this.lookAtAttack(a, foe),
      cancel: () => this.emit(new CancelAttackIntentEvent(a.id)),
    });
  }

  private boat(unit: UnitView): TemplateResult {
    return this.mine({
      glyph: "galley",
      name: "Boat",
      troops: unit.troops(),
      leaving: unit.transportShipState().isRetreating,
      look: () => this.at(unit.tile()),
      cancel: () => this.emit(new CancelBoatIntentEvent(unit.id())),
    });
  }

  private mine(m: {
    glyph: string;
    name: string;
    troops: number;
    leaving: boolean;
    look: () => void;
    cancel: () => void;
  }): TemplateResult {
    return html`<div class="hud-row ${m.leaving ? "opacity-60" : ""}">
      <button
        class="flex min-w-0 flex-1 items-center gap-2 text-left"
        aria-label="Look at ${m.name}"
        @click=${m.look}
      >
        ${icon(
          m.glyph,
          `size-4 text-troops ${m.glyph === "plain-arrow" ? "-rotate-90" : ""}`,
        )}
        <span class="min-w-0 flex-1 truncate"
          >${m.leaving ? "Retreating" : m.name}</span
        >
        <b>${renderTroops(m.troops)}</b>
      </button>
      <button
        class="hud-act text-paper-dim"
        aria-label="Call back"
        data-tip="Call back"
        ?disabled=${m.leaving}
        @click=${m.cancel}
      >
        ${icon("cancel", "size-3.5")}
      </button>
    </div>`;
  }
}
