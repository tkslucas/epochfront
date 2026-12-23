import { AGES } from "@openfront/engine-api/epoch/Ages";
import {
  BUILDINGS,
  buildingName,
} from "@openfront/engine-api/epoch/Structures";
import { techFor } from "@openfront/engine-api/epoch/Techs";
import { WONDER_IDS } from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { html, nothing, type TemplateResult } from "lit";
import { customElement } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import type { Cleanup } from "../Lifecycle";
import { icon } from "../ui/Icon";
import type { TimedMoment } from "../view/EpochView";
import { landOf } from "./bits";
import { PanelElement } from "./PanelElement";
import type { PanelHub } from "./PanelHub";
import { clock } from "./research";
import {
  type Banner,
  type Ceremony,
  merge,
  type Story,
  tell,
  type Toast,
} from "./story";

const BANNER_MS = { mine: 5200, bad: 5600, world: 3800 } as const;
const CEREMONY_MS = 5000;
const TOAST_MS = 4600;
const MAX_TOASTS = 3;
/** News this old is no longer worth stopping for. */
const STALE_MS = 18_000;
const LEAVE_MS = 260;
const percent = (x: number): string => `${Math.round(x * 100)}%`;

type Shown<T> = T & { id: number; at: number; until: number };

/** A victory on its way: everyone sees it until it lands or fails. */
interface Countdown {
  kind: "voyage" | "heritage";
  player: number;
  at: number;
  tile?: TileRef;
}

/** Tells what happens, one big thing at a time. */
@customElement("ef-moments")
export class Moments extends PanelElement {
  private stage: Shown<Banner | Ceremony> | null = null;
  private waiting: Shown<Banner | Ceremony>[] = [];
  private toasts: Shown<Toast>[] = [];
  private toastsWaiting: Toast[] = [];
  private readonly countdowns = new Map<string, Countdown>();
  private nextId = 1;

  protected attach(hub: PanelHub): Cleanup[] {
    return [hub.onMoments((m) => this.hear(hub, m))];
  }

  private hear(hub: PanelHub, moments: readonly TimedMoment[]): void {
    const { game } = hub.context;
    const now = performance.now();
    const me = hub.me?.smallID() ?? -1;
    const old = game.isCatchingUp() || hub.context.game.gameOver();
    for (const m of moments) {
      this.count(m);
      if (old || game.ticks() - m.tick > 150) continue;
      const story = tell(m, {
        me,
        myAge: hub.age,
        player: (id) => hub.player(id),
        racing: (wonder) =>
          (hub.me?.units(UnitType.Wonder) ?? []).some(
            (u) =>
              u.isUnderConstruction() &&
              WONDER_IDS[u.variant() ?? -1] === wonder,
          ),
        atWar: (id) =>
          (hub.me?.incomingAttacks() ?? []).some((a) => a.attackerID === id) ||
          (hub.me?.outgoingAttacks() ?? []).some((a) => a.targetID === id),
      });
      if (story !== null) this.enqueue(story, now);
    }
    this.pace();
    this.requestUpdate();
  }

  private count(m: TimedMoment): void {
    switch (m.kind) {
      case "voyage_countdown":
        this.countdowns.set(`voyage${m.player}`, {
          kind: "voyage",
          player: m.player,
          at: m.at,
          tile: m.tile,
        });
        break;
      case "heritage_countdown":
        this.countdowns.set(`heritage${m.player}`, {
          kind: "heritage",
          player: m.player,
          at: m.at,
        });
        break;
      case "voyage_failed":
        this.countdowns.delete(`voyage${m.player}`);
        break;
      case "heritage_failed":
        this.countdowns.delete(`heritage${m.player}`);
        break;
    }
  }

  private enqueue(story: Story, now: number): void {
    if (story.kind === "toast") {
      const same = this.toasts.find((t) => t.key === story.key);
      if (same !== undefined && now < same.until - LEAVE_MS) {
        Object.assign(same, merge(same, story), { until: now + TOAST_MS });
        return;
      }
      const queued = this.toastsWaiting.findIndex((t) => t.key === story.key);
      if (queued >= 0) {
        this.toastsWaiting[queued] = merge(this.toastsWaiting[queued], story);
      } else {
        this.toastsWaiting.push(story);
      }
      return;
    }
    // Two ages at once: only the later one gets the stage.
    if (story.kind === "ceremony") {
      this.waiting = this.waiting.filter((w) => w.kind !== "ceremony");
    }
    this.waiting.push({ ...story, id: this.nextId++, at: now, until: 0 });
  }

  /** Moves the queues along; called on every beat. */
  private pace(): void {
    const now = performance.now();
    if (this.stage !== null && now >= this.stage.until) this.stage = null;
    if (this.stage === null && this.waiting.length > 0) {
      this.waiting = this.waiting.filter(
        (w) =>
          w.kind === "ceremony" || w.tone !== "world" || now - w.at < STALE_MS,
      );
      // Ours first, then what threatens us, then the rest of the world.
      const rank = (w: Banner | Ceremony) =>
        w.kind === "ceremony"
          ? 0
          : w.tone === "bad"
            ? 1
            : w.tone === "mine"
              ? 2
              : 3;
      this.waiting.sort((a, b) => rank(a) - rank(b) || a.at - b.at);
      const next = this.waiting.shift();
      if (next !== undefined) {
        const hurry = this.waiting.length > 2 ? 0.6 : 1;
        next.until =
          now +
          (next.kind === "ceremony"
            ? CEREMONY_MS
            : BANNER_MS[next.tone] * hurry);
        this.stage = next;
      }
    }
    this.toasts = this.toasts.filter((t) => now < t.until);
    while (this.toasts.length < MAX_TOASTS && this.toastsWaiting.length > 0) {
      this.toasts.push({
        ...this.toastsWaiting.shift()!,
        id: this.nextId++,
        at: now,
        until: now + TOAST_MS,
      });
    }
  }

  render() {
    const hub = this.hub;
    if (hub === null) return nothing;
    this.pace();
    const now = performance.now();
    const { stage } = this;
    return html`<div class="ef-news" style=${this.below()} aria-live="polite">
        ${this.pins(hub)}
        ${
          stage !== null && stage.kind === "banner"
            ? repeat(
                [stage],
                (b) => b.id,
                (b) => this.banner(hub, b, now),
              )
            : nothing
        }
        ${repeat(
          this.toasts,
          (t) => t.id,
          (t) => this.toast(hub, t, now),
        )}
      </div>
      ${
        stage !== null && stage.kind === "ceremony"
          ? repeat(
              [stage],
              (c) => c.id,
              (c) => this.ceremony(hub, c),
            )
          : nothing
      }`;
  }

  /** The news goes under a golden age to pick, and a phone's cards. */
  private below(): string {
    const card =
      document.querySelector(".ef-golden") ??
      (innerWidth > 640 ? null : document.querySelector(".hud-cards"));
    const y = card?.getBoundingClientRect().bottom ?? 0;
    return y > 0 && y < innerHeight / 2 ? `--news:${Math.round(y) + 8}px` : "";
  }

  private pins(hub: PanelHub): TemplateResult[] {
    const now = hub.context.game.ticks();
    if (hub.context.game.gameOver()) return [];
    return [...this.countdowns.values()]
      .filter((c) => c.at > now)
      .map((c) => {
        const mine = c.player === hub.me?.smallID();
        const who = hub.player(c.player);
        const land = who === null ? "Someone" : landOf(who);
        return html`<div
          class="ef-pin ${mine ? "ef-pin-mine" : ""}"
          role="status"
        >
          ${icon(c.kind === "voyage" ? "spaceship" : "laurels-trophy", "size-5")}
          <span class="min-w-0 flex-1 truncate"
            >${
              mine
                ? c.kind === "voyage"
                  ? "Your ship arrives in"
                  : "Heritage victory in"
                : c.kind === "voyage"
                  ? `${land}'s ship arrives in`
                  : `${land} wins by heritage in`
            }</span
          >
          <b class="text-lg leading-none">${clock((c.at - now) / 10)}</b>
          <button
            class="ef-pin-look"
            @click=${() =>
              hub.look(
                c.tile === undefined ? { player: c.player } : { tile: c.tile },
              )}
          >
            Show
          </button>
        </div>`;
      });
  }

  private banner(hub: PanelHub, b: Shown<Banner>, now: number): TemplateResult {
    const leaving = b.until - now <= LEAVE_MS;
    const body = html`<span class="ef-banner-seal"
        >${icon(b.icon, "size-7")}</span
      >
      <span class="min-w-0">
        <span class="ef-banner-title">${b.title}</span>
        ${
          b.line === ""
            ? nothing
            : html`<span class="ef-banner-line">${b.line}</span>`
        }
      </span>`;
    const look = b.look;
    return html`<button
      class="ef-banner ef-banner-${b.tone} ${leaving ? "ef-leave" : ""}"
      style=${b.color === undefined ? "" : `--c:${b.color}`}
      ?disabled=${look === undefined}
      title=${look === undefined ? "" : "Show on the map"}
      @click=${() => {
        if (look !== undefined) hub.look(look);
        b.until = performance.now() + LEAVE_MS;
      }}
    >
      ${body}
    </button>`;
  }

  private toast(hub: PanelHub, t: Shown<Toast>, now: number): TemplateResult {
    const leaving = t.until - now <= LEAVE_MS;
    const { look } = t;
    return html`<button
      class="ef-toast ${leaving ? "ef-leave" : ""}"
      ?disabled=${look === undefined}
      @click=${() => look !== undefined && hub.look(look)}
    >
      <span style="color:${t.color}">${icon(t.icon, "size-5")}</span>
      <span class="min-w-0 truncate"
        ><b>${t.title}</b>${
          t.line === ""
            ? nothing
            : html`<span class="text-paper-dim"> ${t.line}</span>`
        }</span
      >
    </button>`;
  }

  /** A new age of our own: a strip under the news, so the world stays in view. */
  private ceremony(hub: PanelHub, c: Shown<Ceremony>): TemplateResult {
    const age = AGES[c.age];
    const known = hub.context.game.epoch;
    const renamed = BUILDINGS.filter((b) => {
      const tech = techFor(b.type);
      return (
        b.group !== "strike" &&
        c.age > b.from &&
        c.age - b.from < b.names.length &&
        (tech === null || known.knows(tech))
      );
    }).slice(0, 5);
    return html`<div
      class="ef-ceremony"
      style="--c:${age.accent};${this.below()}"
      role="status"
    >
      <div class="ef-ceremony-body">
        <div class="ef-ceremony-head">
          <span class="ef-ceremony-seal">
            <i></i>
            ${icon(age.icon, "size-7")}
          </span>
          <h2>${age.name}</h2>
          ${
            c.first
              ? html`<p class="ef-ceremony-first">First in the world</p>`
              : nothing
          }
        </div>
        <ul>
          ${renamed.map(
            (b) =>
              html`<li>
                ${icon(b.icon, "size-4")}${buildingName(b.type, c.age)}
              </li>`,
          )}
          <li>
            ${icon("world", "size-4")}Hold up to
            ${percent(hub.reachShare(c.age))} of the world (was
            ${percent(hub.reachShare(c.age - 1))})
          </li>
          <li class="text-gold">
            ${icon("sun-radiations", "size-4")}Golden age
          </li>
        </ul>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-moments": Moments;
  }
}
