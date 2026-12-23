import { WONDERS } from "@openfront/engine-api/epoch/Wonders";
import { renderNumber } from "@openfront/engine-lib/Format";
import {
  html,
  nothing,
  type PropertyValues,
  svg,
  type TemplateResult,
} from "lit";
import { customElement, state } from "lit/decorators.js";
import { CloseViewEvent } from "../../InputHandler";
import { type Cleanup, on } from "../../Lifecycle";
import { icon } from "../../ui/Icon";
import { prefersReducedMotion } from "../../utilities/ReducedMotion";
import { colorOf, emblem, fullName, landOf } from "../bits";
import { PanelElement } from "../PanelElement";
import type { PanelHub } from "../PanelHub";
import { ageAccent, ageIcon, ageName, clock } from "../research";
import {
  type Ending,
  endingOf,
  type Mark,
  marksOf,
  type Standing,
  standings,
} from "./facts";
import { canFilm, compose, Film, record } from "./Film";
import type { Recorder } from "./Recorder";

/** Let the last moment breathe before telling the story. */
const PAUSE_MS = 2200;
const PLAY_SECONDS = 24;
const VIDEO_SECONDS = 15;
const CHART_W = 1000;
const CHART_H = 74;

/**
 * Asks whoever runs the page for another game like this one. When nobody
 * answers (preventDefault), leaving goes to the home page.
 */
export const PLAY_AGAIN = "epochfront:play-again";

/** How the game ended, and the story of how it got there. */
@customElement("ef-chronicle")
export class Chronicle extends PanelElement {
  recorder: Recorder | null = null;
  @state() private ending: Ending | null = null;
  @state() private playing = false;
  @state() private saving: number | null = null;
  @state() private caption: Mark | null = null;
  private film: Film | null = null;
  private marks: Mark[] = [];
  private chart: TemplateResult | null = null;
  private at = 0;
  private wasAlive = false;
  /** What has been told already: our fall, then the end. */
  private readonly told = new Set<"fallen" | "over">();
  private due: number | null = null;
  private overAt: number | null = null;
  private standings: readonly Standing[] = [];
  private raf = 0;
  private lastFrame = 0;
  private saveJob: AbortController | null = null;
  private returnFocus: HTMLElement | null = null;

  protected attach(hub: PanelHub): Cleanup[] {
    return [
      hub.subscribe(() => this.watch(hub)),
      on(window, "keydown", this.onKey, { capture: true }),
      on(
        window,
        "keyup",
        (e) => {
          if (this.ending !== null) e.stopPropagation();
        },
        { capture: true },
      ),
      () => this.halt(),
    ];
  }

  /** Watches for the end; the panels' controller calls the recorder. */
  private watch(hub: PanelHub): void {
    const { game } = hub.context;
    if (game.inSpawnPhase()) return;
    const alive = hub.me?.isAlive() ?? false;
    if (alive) this.wasAlive = true;
    const now =
      game.epoch.victory !== null
        ? "over"
        : this.wasAlive && !alive
          ? "fallen"
          : null;
    if (now === null || this.told.has(now)) return;
    if (this.due === null) {
      this.due = performance.now() + PAUSE_MS;
      this.overAt = game.ticks();
      this.record(hub);
    }
    if (performance.now() < this.due) return;
    this.due = null;
    this.told.add(now);
    this.open(hub);
  }

  /** The story so far. The world runs on after the end; the story doesn't. */
  private record(hub: PanelHub): void {
    this.recorder?.tick(true);
    this.standings = standings(hub);
  }

  open(hub: PanelHub): void {
    const { game } = hub.context;
    const { recorder } = this;
    if (recorder === null) return;
    if (!game.gameOver()) this.record(hub);
    hub.context.bus.emit(new CloseViewEvent());
    this.returnFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const end = recorder.tickAt(this.last);
    this.marks = marksOf(hub).filter((m) => m.tick <= end);
    this.film = new Film(
      game,
      recorder,
      game.epoch.chronicle.flatMap((m) =>
        m.kind === "wonder_built"
          ? [
              {
                tick: m.tick,
                x: game.x(m.tile),
                y: game.y(m.tile),
                icon: WONDERS.find((w) => w.id === m.wonder)!.icon,
              },
            ]
          : [],
      ),
    );
    this.chart = this.drawChart(hub, recorder);
    this.ending = endingOf(hub, this.overAt ?? game.ticks(), this.began());
    if (prefersReducedMotion()) {
      this.at = 1;
    } else {
      this.at = 0;
      this.play();
    }
  }

  close(): void {
    this.halt();
    this.ending = null;
    this.film = null;
    this.returnFocus?.focus({ preventScroll: true });
  }

  private onKey = (e: KeyboardEvent): void => {
    if (this.ending === null) return;
    // The game's own keys rest while the story is told.
    e.stopPropagation();
    if (e.key === "Escape") this.close();
    else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      this.toggle();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      this.seek(this.at + (e.key === "ArrowLeft" ? -0.02 : 0.02));
    }
  };

  // ---- Playing ----

  private get last(): number {
    return Math.max(1, (this.recorder?.length ?? 1) - 1);
  }

  private play(): void {
    if (this.at >= 1) this.at = 0;
    this.playing = true;
    this.lastFrame = performance.now();
    cancelAnimationFrame(this.raf);
    const step = (now: number) => {
      const seconds = Math.min(PLAY_SECONDS, Math.max(8, this.last / 5));
      this.at = Math.min(1, this.at + (now - this.lastFrame) / 1000 / seconds);
      this.lastFrame = now;
      this.show();
      if (this.at >= 1) this.playing = false;
      else this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  private halt(): void {
    cancelAnimationFrame(this.raf);
    this.playing = false;
    this.saveJob?.abort();
    this.saveJob = null;
  }

  private toggle = (): void => {
    if (this.playing) {
      cancelAnimationFrame(this.raf);
      this.playing = false;
    } else this.play();
  };

  private seek(at: number): void {
    cancelAnimationFrame(this.raf);
    this.playing = false;
    this.at = Math.max(0, Math.min(1, at));
    this.show();
  }

  /** The map, the hand on the timeline and the caption, at `at`. */
  private show(): void {
    const { film, recorder } = this;
    if (film === null || recorder === null) return;
    film.draw(Math.round(this.at * this.last));
    const hand = this.querySelector<HTMLElement>(".ef-hand");
    if (hand !== null) hand.style.left = `${this.at * 100}%`;
    const tick = recorder.tickAt(Math.round(this.at * this.last));
    const time = this.querySelector(".ef-story-time");
    if (time !== null) time.textContent = this.timeAt(tick);
    const caption = this.captionAt(tick);
    if (caption !== this.caption) this.caption = caption;
  }

  private began(): number {
    const { game } = this.hub!.context;
    return game.ticks() - game.ticksSinceStart();
  }

  private timeAt(tick: number): string {
    return clock((tick - this.began()) / 10);
  }

  private captionAt(tick: number): Mark | null {
    let best: Mark | null = null;
    for (const m of this.marks) {
      if (m.tick > tick) break;
      if (
        best === null ||
        m.weight >= best.weight ||
        m.tick - best.tick > 300
      ) {
        best = m;
      }
    }
    return best;
  }

  private place(tick: number): number {
    return (this.recorder?.frameAt(tick) ?? 0) / this.last;
  }

  private onScrub = (e: PointerEvent): void => {
    const box = e.currentTarget as HTMLElement;
    box.setPointerCapture(e.pointerId);
    const to = (m: PointerEvent) => {
      const r = box.getBoundingClientRect();
      this.seek((m.clientX - r.left) / r.width);
    };
    to(e);
    const move = on<PointerEvent>(box, "pointermove", to);
    const up = on<PointerEvent>(box, "lostpointercapture", () => {
      move();
      up();
    });
  };

  // ---- Saving ----

  private async save(): Promise<void> {
    const { film, recorder, ending } = this;
    if (film === null || recorder === null || ending === null) return;
    this.seek(0);
    const job = new AbortController();
    this.saveJob = job;
    this.saving = 0;
    const width = Math.min(1280, film.width);
    const mapHeight = Math.round((film.height * width) / film.width);
    const color = ageAccent(ending.winner?.age() ?? this.hub!.age);
    let shown = 0;
    try {
      const video = await record(
        width,
        mapHeight + 100,
        VIDEO_SECONDS,
        (ctx, at) => {
          const frame = Math.round(at * this.last);
          film.draw(frame);
          const tick = recorder.tickAt(frame);
          compose(
            ctx,
            film,
            { title: ending.title, line: ending.line, color },
            at >= 1 ? "" : (this.captionAt(tick)?.text ?? ""),
            this.timeAt(tick),
          );
        },
        (at) => {
          if (at - shown < 0.02) return;
          shown = at;
          this.saving = Math.min(1, at);
        },
        job.signal,
      );
      if (video === null) return;
      const name = `epochfront-${landOf(ending.winner ?? this.hub!.me!)
        .toLowerCase()
        .replaceAll(" ", "-")}.${video.extension}`;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(video.blob);
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    } finally {
      this.saving = null;
      if (this.saveJob === job) this.saveJob = null;
    }
  }

  // ---- Leaving ----

  private again = (): void => {
    const context = this.context!;
    const asked = new CustomEvent(PLAY_AGAIN, { cancelable: true });
    this.close();
    window.dispatchEvent(asked);
    if (!asked.defaultPrevented) context.exit();
  };

  // ---- Drawing ----

  render() {
    const hub = this.hub;
    if (hub === null) return nothing;
    const { ending } = this;
    if (ending === null) {
      return this.told.size > 0 && hub.open === null
        ? html`<button class="ef-reopen panel" @click=${() => this.open(hub)}>
            ${icon("tied-scroll", "size-5")}Chronicle
          </button>`
        : nothing;
    }
    const who = ending.winner ?? hub.me;
    const over = ending.winner !== null || ending.how !== null;
    return html`<section
      class="ef-chronicle"
      style="--c:${who === null ? "#b08d57" : colorOf(who)}"
      role="dialog"
      aria-modal="true"
      aria-label="Chronicle"
      tabindex="-1"
    >
      <div class="ef-chronicle-page">
        <header>
          ${who === null ? nothing : emblem(who, 84)}
          <div class="min-w-0 flex-1">
            <h2>${ending.title}</h2>
            <p>${ending.line}</p>
          </div>
        </header>
        <div class="ef-story">
          <div class="ef-story-map">
            ${this.film?.canvas}
            <span class="ef-story-time"></span>
          </div>
          <p class="ef-story-caption">
            ${
              this.caption === null
                ? nothing
                : html`<span style="color:${this.caption.color}"
                      >${icon(this.caption.icon, "size-5")}</span
                    >${this.caption.text}`
            }
          </p>
          ${this.timeline()}
        </div>
        <aside>${this.table(hub)} ${this.totals(hub)}</aside>
        <footer>
          <button class="btn btn-main min-h-11 px-6" @click=${this.again}>
            Play again
          </button>
          <button class="btn min-h-11" @click=${() => this.close()}>
            ${over ? "Look at the world" : "Keep watching"}
          </button>
          ${
            canFilm()
              ? html`<button
                  class="btn min-h-11"
                  ?disabled=${this.saving !== null}
                  @click=${() => void this.save()}
                >
                  ${
                    this.saving === null
                      ? "Save as video"
                      : `Recording ${Math.round(this.saving * 100)}%`
                  }
                </button>`
              : nothing
          }
          <button
            class="btn btn-quiet min-h-11"
            @click=${() => this.context!.exit()}
          >
            ${icon("exit-door", "size-4")}Leave
          </button>
        </footer>
      </div>
    </section>`;
  }

  private timeline(): TemplateResult {
    // The weightiest marks first; one that would sit on another gives way.
    const apart = innerWidth < 640 ? 0.085 : 0.026;
    const placed: { m: Mark; x: number }[] = [];
    for (const m of [...this.marks].sort((a, b) => b.weight - a.weight)) {
      const x = this.place(m.tick);
      if (placed.every((p) => Math.abs(p.x - x) > apart)) placed.push({ m, x });
    }
    return html`<div class="ef-timeline">
      <button
        class="ef-play"
        aria-label=${this.playing ? "Pause" : "Play"}
        @click=${this.toggle}
      >
        ${icon(this.playing ? "pause-button" : "play-button", "size-7")}
      </button>
      <div class="ef-track" @pointerdown=${this.onScrub}>
        <div class="ef-marks">
          ${placed.map(
            ({ m, x }) =>
              html`<span
                style="left:${x * 100}%;--c:${m.color}"
                title="${this.timeAt(m.tick)}  ${m.text}"
                >${icon(m.icon, "size-3.5")}</span
              >`,
          )}
        </div>
        ${this.chart}
        <i class="ef-hand" style="left:${this.at * 100}%"></i>
      </div>
    </div>`;
  }

  /** Everyone's share of the land through time, stacked. */
  private drawChart(hub: PanelHub, recorder: Recorder): TemplateResult {
    const points = recorder.shares(220);
    const most = new Map<number, number>();
    let top = 1;
    for (const { held } of points) {
      let sum = 0;
      for (const [id, n] of held) {
        sum += n;
        most.set(id, Math.max(most.get(id) ?? 0, n));
      }
      top = Math.max(top, sum);
    }
    const me = hub.me?.smallID() ?? -1;
    const order = [...most.keys()]
      .filter((id) => hub.player(id)?.epoch() !== undefined)
      .sort(
        (a, b) =>
          Number(b === me) - Number(a === me) || most.get(b)! - most.get(a)!,
      );
    const base = points.map(() => 0);
    const x = (i: number) => (i * CHART_W) / Math.max(1, points.length - 1);
    const y = (n: number) => CHART_H - (n / top) * CHART_H;
    const bands = order.map((id) => {
      const lower = [...base];
      points.forEach((p, i) => (base[i] += p.held.get(id) ?? 0));
      const up = base.map((n, i) => `${x(i).toFixed(1)},${y(n).toFixed(1)}`);
      const down = lower
        .map((n, i) => `${x(i).toFixed(1)},${y(n).toFixed(1)}`)
        .reverse();
      return svg`<path d="M${up.join("L")}L${down.join("L")}Z" fill=${colorOf(hub.player(id)!)} stroke="#11171b" stroke-width=".8"></path>`;
    });
    return html`<svg
      class="ef-chart"
      viewBox="0 0 ${CHART_W} ${CHART_H}"
      preserveAspectRatio="none"
      aria-label="Land held by each civilization"
    >
      ${bands}
    </svg>`;
  }

  private table(hub: PanelHub): TemplateResult {
    const mine = hub.me?.smallID();
    return html`<ol class="ef-standings scroll-thin">
      ${this.standings.map(({ player, share, age, wonders, fell }, i) => {
        return html`<li
          class="${player.smallID() === mine ? "ef-standing-me" : ""} ${
            fell === null ? "" : "ef-standing-fell"
          }"
        >
          <span class="w-5 text-right text-paper-dim">${i + 1}</span>
          ${emblem(player, 30)}
          <span class="min-w-0 flex-1 truncate font-bold"
            >${fullName(player)}</span
          >
          ${
            fell === null
              ? html`<span class="flex w-10 items-center gap-1" title="Wonders"
                    >${
                      wonders > 0
                        ? html`${icon("great-pyramid", "size-4 text-gold")}${
                            wonders
                          }`
                        : nothing
                    }</span
                  >
                  <span title=${ageName(age)} style="color:${ageAccent(age)}"
                    >${icon(ageIcon(age), "size-5")}</span
                  >
                  <b class="w-11 text-right">${Math.round(share * 100)}%</b>`
              : html`<span class="text-sm text-paper-dim"
                  >Fell at ${this.timeAt(fell)}</span
                >`
          }
        </li>`;
      })}
    </ol>`;
  }

  private totals(hub: PanelHub): TemplateResult | typeof nothing {
    const { own, me } = hub;
    if (own === null || me === null) return nothing;
    const { chronicle } = hub.context.game.epoch;
    const mine = me.smallID();
    const count = (kind: string) =>
      chronicle.filter((m) => m.kind === kind && m.player === mine).length;
    const land = hub.context.game.numLandTiles();
    const cells = this.recorder!;
    const widest =
      Math.max(0, ...cells.shares(120).map((p) => p.held.get(mine) ?? 0)) /
      Math.max(1, (cells.cols * cells.rows * land) / this.area(hub));
    const facts: [string, string][] = [
      [`${Math.min(100, Math.round(widest * 100))}%`, "Widest reach"],
      [`${own.known.length}`, "Technologies"],
      [`${own.eurekas.length}`, "Eurekas"],
      [`${own.doctrines.length}`, "Doctrines"],
      [`${count("wonder_built")}`, "Wonders built"],
      [`${count("conquest")}`, "Rivals conquered"],
      [`${count("village")}`, "Villages reached"],
      [renderNumber(me.goldEarned()), "Gold earned"],
    ];
    return html`<dl class="ef-totals">
      ${facts.map(
        ([n, label]) =>
          html`<div>
            <dd>${n}</dd>
            <dt>${label}</dt>
          </div>`,
      )}
    </dl>`;
  }

  private area(hub: PanelHub): number {
    return hub.context.game.width() * hub.context.game.height();
  }

  protected updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has("ending") && this.ending !== null) {
      this.querySelector<HTMLElement>(".ef-chronicle")?.focus({
        preventScroll: true,
      });
      this.show();
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-chronicle": Chronicle;
  }
}
