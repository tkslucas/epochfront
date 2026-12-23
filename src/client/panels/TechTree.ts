import {
  AGES,
  LAST_AGE,
  TECHS_TO_ADVANCE,
} from "@openfront/engine-api/epoch/Ages";
import {
  type QueuePlace,
  researchPath,
  techDef,
  type TechId,
} from "@openfront/engine-api/epoch/Techs";
import { eurekaShare } from "@openfront/engine-lib/epoch/Rules";
import { renderNumber } from "@openfront/engine-lib/Format";
import {
  html,
  nothing,
  type PropertyValues,
  svg,
  type TemplateResult,
} from "lit";
import { customElement, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { all, type Cleanup, on } from "../Lifecycle";
import { icon } from "../ui/Icon";
import { closeButton, plural } from "./bits";
import { PanelElement } from "./PanelElement";
import type { PanelHub } from "./PanelHub";
import {
  ageAccent,
  ALL_TECHS,
  bonusesOf,
  clock,
  EUREKA_SHARE,
  eurekaCount,
  techStates,
  type TechState,
  techsToAdvance,
  unlocksOf,
} from "./research";

const CARD_W = 236;
const GAP_X = 68;
const COLUMN = CARD_W + GAP_X;
const ROWS = 6;
const HEAD = 58;
const ROW_GAP = 13;
const WIDTH = COLUMN * AGES.length + 24;
const DRAG_PX = 6;

const cardX = (age: number): number => age * COLUMN + GAP_X / 2 + 12;

/** From a requirement to what needs it, around any card between them. */
function edge(from: TechId, to: TechId, step: number, port: number): string {
  const a = techDef(from);
  const b = techDef(to);
  const middle = (row: number) => HEAD + row * step + (step - ROW_GAP) / 2;
  const x1 = cardX(a.age) + CARD_W;
  const y1 = middle(a.row);
  const x2 = cardX(b.age);
  const y2 = middle(b.row) + port;
  if (a.age === b.age) {
    const out = x1 + GAP_X * 0.62;
    return `M${x1},${y1}C${out},${y1} ${out},${y2} ${x1},${y2}`;
  }
  const bend = GAP_X * 0.52;
  if (b.age - a.age === 1) {
    return `M${x1},${y1}C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`;
  }
  // Through the gap between rows, past the ages in between.
  const lane = HEAD + Math.max(a.row, b.row) * step - ROW_GAP / 2;
  const left = cardX(a.age + 1) - 6;
  const right = cardX(b.age - 1) + CARD_W + 6;
  return (
    `M${x1},${y1}C${x1 + bend},${y1} ${left - bend},${lane} ${left},${lane}` +
    `L${right},${lane}C${right + bend},${lane} ${x2 - bend},${y2} ${x2},${y2}`
  );
}

const EDGES = ALL_TECHS.flatMap((def) => {
  const from = [...def.requires].sort(
    (a, b) => techDef(a as TechId).row - techDef(b as TechId).row,
  );
  return from.map((r, i) => ({
    from: r as TechId,
    to: def.id,
    port: (i - (from.length - 1) / 2) * 16,
  }));
});

/** Every technology, from the first fire to the stars. */
@customElement("ef-tech-tree")
export class TechTree extends PanelElement {
  @state() private pointed: TechId | null = null;
  /** Picked by touch, where there is no hovering. */
  @state() private picked: TechId | null = null;
  @state() private step = 112;
  private dragged = false;
  private shown = false;
  private stopWatching: Cleanup | null = null;

  render() {
    const hub = this.hub;
    const own = hub?.own;
    if (hub === null || own === null || own === undefined) return nothing;
    if (hub.open !== "research") return nothing;
    const states = techStates(own, hub.age);
    const focus = this.picked ?? this.pointed;
    const path =
      focus === null || own.known.includes(focus)
        ? null
        : new Set(researchPath(focus, new Set(own.known)));
    return html`<section
      class="ef-tree panel"
      role="dialog"
      aria-label="Technologies"
      tabindex="-1"
      @keydown=${this.onKey}
    >
      ${this.header(hub, states)}
      <div class="hairline"></div>
      <div
        class="ef-tree-scroll scroll-thin"
        @scroll=${() => (this.pointed = null)}
        @pointerdown=${this.onPan}
        @pointerleave=${() => (this.pointed = null)}
      >
        <div
          class="relative"
          style="width:${WIDTH}px;height:${HEAD + ROWS * this.step}px"
        >
          ${AGES.map((_, age) => this.column(age, hub.age))}
          <div class="ef-age-heads">
            ${AGES.map((_, age) => this.heading(age, hub.age, own.known))}
          </div>
          ${this.edges(states, path)}
          ${ALL_TECHS.map((def) =>
            this.card(states.get(def.id)!, hub.age, path),
          )}
        </div>
      </div>
      ${
        this.picked === null
          ? this.tooltip(states)
          : this.sheet(states.get(this.picked)!, states)
      }
    </section>`;
  }

  // ---- Parts ----

  private header(
    hub: PanelHub,
    states: ReadonlyMap<TechId, TechState>,
  ): TemplateResult {
    const own = hub.own!;
    const need = techsToAdvance(own.known, hub.age);
    const now = own.queue.length > 0 ? states.get(own.queue[0])! : null;
    const total = own.queue.reduce((s, id) => s + states.get(id)!.seconds, 0);
    return html`<header class="flex items-center gap-x-5 gap-y-1 px-4 py-2.5">
      <h2 class="panel-title">Technologies</h2>
      <span
        class="flex items-center gap-1.5 font-bold text-science"
        title="Science per second"
      >
        ${icon("erlenmeyer", "size-4")}${own.science.toFixed(1)}
      </span>
      <span class="hidden min-w-0 flex-1 truncate text-paper-dim sm:block">
        ${
          now === null
            ? "Pick a goal: what it needs comes first by itself"
            : html`<b class="text-paper">${now.def.name}</b> in
                ${clock(now.seconds)}${
                  own.queue.length > 1
                    ? `, then ${own.queue
                        .slice(1, 4)
                        .map((id) => techDef(id).name)
                        .join(", ")}${
                        own.queue.length > 4
                          ? ` and ${own.queue.length - 4} more`
                          : ""
                      }. ${clock(total)} in all`
                    : ""
                }`
        }
      </span>
      <span class="ml-auto flex items-center gap-2 sm:ml-0">
        ${
          hub.age < LAST_AGE
            ? html`<span class="hidden text-sm text-paper-dim md:block"
                  >${plural(need, "technology", "technologies")} to the
                  ${AGES[hub.age + 1].name}</span
                >
                <span
                  class="flex gap-1"
                  role="img"
                  aria-label="${need} to go"
                  title="${need} more to the ${AGES[hub.age + 1].name}"
                >
                  ${Array.from(
                    { length: TECHS_TO_ADVANCE },
                    (_, i) =>
                      html`<i
                        class="size-2.5 rotate-45 rounded-[2px] border border-age ${
                          i < TECHS_TO_ADVANCE - need ? "bg-age" : ""
                        }"
                      ></i>`,
                  )}
                </span>`
            : nothing
        }
      </span>
      ${closeButton(() => hub.close())}
    </header>`;
  }

  private column(age: number, now: number): TemplateResult {
    const def = AGES[age];
    return html`<div
      class="ef-age-column"
      style="--c:${def.accent};left:${
        cardX(age) - GAP_X / 2
      }px;width:${COLUMN}px;opacity:${age > now ? 0.55 : 1}"
    >
      <span class="ef-age-mark">${icon(def.icon, "size-full")}</span>
    </div>`;
  }

  private heading(
    age: number,
    now: number,
    known: readonly TechId[],
  ): TemplateResult {
    const def = AGES[age];
    const have = known.filter((id) => techDef(id).age === age).length;
    return html`<div
      class="ef-age-head"
      style="--c:${def.accent};left:${cardX(age)}px;width:${CARD_W}px;opacity:${
        age > now ? 0.75 : 1
      }"
    >
      ${icon(def.icon, "size-6")}
      <span class="font-title text-xl leading-none">${def.name}</span>
      <span
        class="ml-auto flex items-center gap-1 text-sm text-paper-dim"
        title=${age <= now ? "Known" : "Share of the world this age can hold"}
        >${
          age <= now
            ? `${have}/${ROWS}`
            : html`${icon("world", "size-3.5")}${Math.round(
                this.hub!.reachShare(age) * 100,
              )}%`
        }</span
      >
    </div>`;
  }

  private edges(
    states: ReadonlyMap<TechId, TechState>,
    path: ReadonlySet<TechId> | null,
  ): TemplateResult {
    const drawn = EDGES.map((e) => {
      const to = states.get(e.to)!;
      const from = states.get(e.from)!;
      const lit = path !== null && path.has(e.to);
      const kind = lit
        ? "lit"
        : to.status === "known"
          ? "known"
          : to.status === "queued" || to.status === "researching"
            ? "next"
            : from.status === "known"
              ? "ready"
              : "far";
      const z = ["far", "ready", "known", "next", "lit"].indexOf(kind);
      return { ...e, kind, z, color: ageAccent(from.def.age) };
    }).sort((a, b) => a.z - b.z);
    return html`<svg
      class="pointer-events-none absolute inset-0 ${
        path === null ? "" : "ef-edges-dim"
      }"
      width=${WIDTH}
      height=${HEAD + ROWS * this.step}
      fill="none"
      aria-hidden="true"
    >
      ${drawn.map((e) => {
        const d = edge(e.from, e.to, this.step, e.port);
        return svg`<path class="ef-edge-case" d=${d}></path><path class="ef-edge ef-edge-${e.kind}" style="--c:${e.color}" d=${d}></path>`;
      })}
    </svg>`;
  }

  private card(
    s: TechState,
    age: number,
    path: ReadonlySet<TechId> | null,
  ): TemplateResult {
    const { def, status } = s;
    const unlocks = unlocksOf(def, age).filter((u) => u.kind !== "effect");
    const bonuses = bonusesOf(def);
    if (def.effect !== undefined) bonuses.unshift(def.effect);
    const tall = this.step >= 100;
    const count = eurekaCount(s);
    const names = unlocks.length > 0 && unlocks.length < 3;
    return html`<button
      class=${classMap({
        "ef-tech": true,
        [`ef-tech-${status}`]: true,
        "ef-tech-far": def.age > age,
        "ef-tech-off": path !== null && !path.has(def.id) && status !== "known",
      })}
      style="--c:${ageAccent(def.age)};left:${cardX(def.age)}px;top:${
        HEAD + def.row * this.step
      }px;width:${CARD_W}px;height:${this.step - ROW_GAP}px"
      data-tech=${def.id}
      aria-label="${def.name}, ${status}"
      @click=${(e: MouseEvent) => this.onPick(e, def.id)}
      @contextmenu=${(e: MouseEvent) => this.onDrop(e, def.id)}
      @pointerenter=${(e: PointerEvent) => {
        if (e.pointerType === "mouse") this.pointed = def.id;
      }}
      @pointerleave=${() => (this.pointed = null)}
      @focus=${(e: FocusEvent) => {
        if ((e.target as HTMLElement).matches(":focus-visible")) {
          this.pointed = def.id;
        }
      }}
      @blur=${() => (this.pointed = null)}
    >
      <span class="ef-tech-seal">
        ${icon(def.icon, "size-6")}
        ${
          s.order > 0 && status !== "researching"
            ? html`<b class="ef-tech-order">${s.order}</b>`
            : nothing
        }
        ${
          status === "known"
            ? html`<b class="ef-tech-order ef-tech-done"
                >${icon("check-mark", "size-2.5")}</b
              >`
            : nothing
        }
      </span>
      <span class="min-w-0 flex-1">
        <span class="flex items-baseline justify-between gap-1.5">
          <span class="ef-tech-name">${def.name}</span>
          ${
            status === "known"
              ? nothing
              : html`<span class="ef-tech-time">${clock(s.seconds)}</span>`
          }
        </span>
        ${
          unlocks.length > 0
            ? html`<span class="ef-tech-unlocks"
                >${unlocks.map(
                  (u, i) =>
                    html`<span
                      class="ef-unlock ef-unlock-${u.kind}"
                      style=${u.color === undefined ? "" : `color:${u.color}`}
                      >${icon(u.icon, "size-3.5")}${
                        names &&
                        (i === 0 || unlocks[0].name.length + u.name.length < 21)
                          ? u.name
                          : nothing
                      }</span
                    >`,
                )}</span
              >`
            : nothing
        }
        ${
          bonuses.length > 0 && (tall || unlocks.length === 0)
            ? html`<span
                class="ef-tech-bonus ${
                  unlocks.length === 0 && tall ? "line-clamp-2" : "line-clamp-1"
                }"
                >${bonuses.join(", ")}</span
              >`
            : nothing
        }
        ${
          status === "known"
            ? nothing
            : html`<span class="ef-tech-eureka ${s.eureka ? "text-gold" : ""}"
                >${icon(s.eureka ? "check-mark" : "light-bulb", "size-3")}<span
                  class="truncate"
                  >${def.eureka.text}</span
                >${count === "" ? nothing : html`<b>${count}</b>`}</span
              >`
        }
      </span>
      ${
        status !== "known" && s.have > 0
          ? html`<i class="ef-tech-progress"
              ><i style="transform:scaleX(${s.have / Math.max(1, s.cost)})"></i
            ></i>`
          : nothing
      }
    </button>`;
  }

  private details(
    s: TechState,
    states: ReadonlyMap<TechId, TechState>,
  ): TemplateResult {
    const { def } = s;
    const own = this.hub!.own!;
    const me = this.hub!.me;
    const share = me === null ? EUREKA_SHARE : eurekaShare(me);
    const path = researchPath(def.id, new Set(own.known));
    const total = path.reduce((sum, id) => sum + states.get(id)!.seconds, 0);
    const count = eurekaCount(s);
    return html`
      <div class="flex items-baseline justify-between gap-3">
        <h3 class="font-title text-xl leading-6">${def.name}</h3>
        ${
          s.status === "known"
            ? html`<span class="text-sm text-good">Known</span>`
            : html`<span class="flex items-center gap-1 text-sm text-science"
                >${icon("erlenmeyer", "size-3.5")}${renderNumber(
                  s.have,
                )}/${renderNumber(s.cost)}</span
              >`
        }
      </div>
      <p class="mt-0.5 font-title text-[0.95rem] text-parchment-deep italic">
        ${def.line}
      </p>
      <ul class="mt-2 flex flex-col gap-1">
        ${unlocksOf(def, this.hub!.age).map(
          (u) =>
            html`<li class="flex items-start gap-2 leading-tight">
              ${icon(u.icon, "size-4 mt-px text-brass-light")}
              <span
                ><b>${u.kind === "resource" ? u.does : u.name}</b>${
                  u.kind === "resource" || u.does === ""
                    ? nothing
                    : html`<span class="text-paper-dim">
                        ${u.kind === "wonder" ? "(wonder)" : `· ${u.does}`}</span
                      >`
                }</span
              >
            </li>`,
        )}
        ${bonusesOf(def).map(
          (b) =>
            html`<li class="flex items-start gap-2 leading-tight">
              ${icon("upgrade", "size-4 mt-px text-good")}<span>${b}</span>
            </li>`,
        )}
      </ul>
      ${
        s.status === "known"
          ? nothing
          : html`<p
                class="mt-2 flex items-start gap-2 leading-tight ${
                  s.eureka ? "text-gold" : ""
                }"
              >
                ${icon(
                  s.eureka ? "check-mark" : "light-bulb",
                  "size-4 mt-px text-gold",
                )}
                <span
                  >${
                    s.eureka
                      ? `Eureka met: ${def.eureka.text.toLowerCase()}`
                      : `${def.eureka.text}${count === "" ? "" : ` (${count})`}`
                  }
                  <span class="text-paper-dim"
                    >· ${s.eureka ? "paid" : "pays"}
                    ${Math.round(share * 100)}%</span
                  ></span
                >
              </p>
              ${
                path.length > 1
                  ? html`<p class="mt-2 text-sm text-paper-dim">
                      ${clock(total)} with the ${path.length - 1} before it
                    </p>`
                  : nothing
              }`
      }
    `;
  }

  private tooltip(
    states: ReadonlyMap<TechId, TechState>,
  ): TemplateResult | typeof nothing {
    if (this.pointed === null) return nothing;
    const at = this.querySelector(`[data-tech=${this.pointed}]`);
    if (at === null) return nothing;
    const box = this.querySelector(".ef-tree")!.getBoundingClientRect();
    const card = at.getBoundingClientRect();
    const width = 316;
    const right = card.right - box.left + 10;
    const x =
      right + width < box.width ? right : card.left - box.left - width - 10;
    const fromTop = card.top - box.top < box.height * 0.52;
    const y = fromTop
      ? `top:${Math.max(8, card.top - box.top - 8)}px`
      : `bottom:${Math.max(8, box.bottom - card.bottom - 8)}px`;
    return html`<div
      class="ef-tip panel pointer-events-none absolute z-20 p-3 text-[0.95rem]"
      style="left:${x}px;${y};width:${width}px"
      role="tooltip"
    >
      ${this.details(states.get(this.pointed)!, states)}
      ${this.ways(states.get(this.pointed)!)}
    </div>`;
  }

  /** What the mouse does to a tech. */
  private ways(s: TechState): TemplateResult | typeof nothing {
    if (s.status === "known") return nothing;
    const ways = [
      ...(s.status === "researching" ? [] : [["Click", "to learn it next"]]),
      ...(s.order > 0
        ? [["Right-click", "to take it out of the queue"]]
        : [["Shift-click", "to queue it last"]]),
    ];
    return html`<div class="hairline my-2"></div>
      <p class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-paper-dim">
        ${ways.map(
          ([way, does]) =>
            html`<span><b class="text-paper">${way}</b> ${does}</span>`,
        )}
      </p>`;
  }

  private sheet(
    s: TechState,
    states: ReadonlyMap<TechId, TechState>,
  ): TemplateResult {
    const done = s.status === "known";
    const go = (place: QueuePlace) => {
      this.hub?.research(s.def.id, place);
      this.picked = null;
    };
    return html`<div class="ef-sheet panel">
      ${this.details(s, states)}
      <div class="mt-3 flex gap-2">
        ${
          done
            ? nothing
            : html`<button
                  class="btn btn-main min-h-11 flex-1"
                  ?disabled=${s.status === "researching"}
                  @click=${() => go("first")}
                >
                  ${s.status === "researching" ? "Learning" : "Research"}
                </button>
                <button
                  class="btn min-h-11 flex-1"
                  @click=${() => go(s.order > 0 ? "out" : "last")}
                >
                  ${s.order > 0 ? "Take out" : "Queue"}
                </button>`
        }
        <button
          class="btn btn-quiet min-h-11"
          @click=${() => (this.picked = null)}
        >
          Close
        </button>
      </div>
    </div>`;
  }

  // ---- Opening ----

  protected updated(changed: PropertyValues): void {
    super.updated(changed);
    const root = this.querySelector<HTMLElement>(".ef-tree");
    if (root === null) {
      this.shown = false;
      this.stopWatching?.();
      this.stopWatching = null;
      if (this.picked !== null) this.picked = null;
      if (this.pointed !== null) this.pointed = null;
      return;
    }
    if (this.shown) return;
    this.shown = true;
    root.focus({ preventScroll: true });
    const scroll = this.querySelector<HTMLElement>(".ef-tree-scroll")!;
    const fit = () => {
      const room = (scroll.clientHeight - HEAD - 4) / ROWS;
      this.step = Math.floor(Math.max(92, Math.min(136, room)));
    };
    fit();
    const age = this.hub!.age;
    const narrow = scroll.clientWidth < 700;
    scroll.scrollLeft = cardX(age) - (narrow ? 16 : COLUMN * 0.36);
    const size = new ResizeObserver(fit);
    size.observe(scroll);
    this.stopWatching = all(
      () => size.disconnect(),
      on(scroll, "wheel", this.onWheel, { passive: false }),
    );
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.stopWatching?.();
    this.stopWatching = null;
    this.shown = false;
  }

  // ---- Input ----

  private onPick(e: MouseEvent, id: TechId): void {
    if (this.dragged) return;
    if ((e as PointerEvent).pointerType === "touch") {
      this.picked = this.picked === id ? null : id;
      return;
    }
    this.hub?.research(id, e.shiftKey ? "last" : "first");
  }

  private onDrop(e: MouseEvent, id: TechId): void {
    e.preventDefault();
    if (this.hub?.own?.queue.includes(id)) this.hub.research(id, "out");
  }

  private onWheel = (e: WheelEvent): void => {
    const box = e.currentTarget as HTMLElement;
    const tall = box.scrollHeight > box.clientHeight + 2;
    if (e.ctrlKey || (tall && !e.shiftKey) || e.deltaX !== 0) return;
    e.preventDefault();
    box.scrollLeft += e.deltaY;
  };

  /** Dragging with a mouse; touch scrolls by itself. */
  private onPan = (e: PointerEvent): void => {
    this.dragged = false;
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const box = e.currentTarget as HTMLElement;
    const start = { x: e.clientX, y: e.clientY };
    const from = { x: box.scrollLeft, y: box.scrollTop };
    const stop = all(
      on(window, "pointermove", (m) => {
        const dx = m.clientX - start.x;
        const dy = m.clientY - start.y;
        if (!this.dragged && Math.hypot(dx, dy) < DRAG_PX) return;
        this.dragged = true;
        box.classList.add("cursor-grabbing");
        box.scrollLeft = from.x - dx;
        box.scrollTop = from.y - dy;
      }),
      on(window, "pointerup", () => {
        box.classList.remove("cursor-grabbing");
        stop();
      }),
    );
  };

  /** Arrows walk the tree instead of moving the map behind it. */
  private onKey = (e: KeyboardEvent): void => {
    const move = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (move === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    const at = (e.target as HTMLElement).dataset.tech as TechId | undefined;
    const def = at === undefined ? null : techDef(at);
    const age = def === null ? this.hub!.age : def.age + move[0];
    const row = def === null ? 0 : def.row + move[1];
    const next = ALL_TECHS.find((t) => t.age === age && t.row === row);
    this.querySelector<HTMLElement>(`[data-tech=${next?.id}]`)?.focus();
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-tech-tree": TechTree;
  }
}
