import {
  AGES,
  LAST_AGE,
  TECHS_TO_ADVANCE,
} from "@openfront/engine-api/epoch/Ages";
import { pathIndex, PATHS } from "@openfront/engine-api/epoch/Paths";
import {
  type QueuePlace,
  researchPath,
  type TechDef,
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

/** The age being played has room to say what its technologies give. */
const OPEN_W = 268;
/** The others are an icon and a name, as wide as fits. */
const SLIM_MIN = 134;
const SLIM_MAX = 172;
const GAP_X = 12;
/** The names of the rows, kept in view on the left. */
const LABEL_W = 40;
const ROWS = PATHS.length;
const HEAD = 52;
const ROW = 96;
const ROW_GAP = 12;
const HEIGHT = HEAD + ROWS * ROW;
const SEAL = 40;
/** From the top of a card to the middle of its icon. */
const SEAL_Y = 28;
const DRAG_PX = 6;

const rowOf = (def: TechDef): number => pathIndex(def.path);

/** Each technology needs the one before it in its row, and some another's. */
const EDGES = ALL_TECHS.flatMap((def) =>
  def.requires.map((r) => ({ from: r as TechId, to: def.id })),
);

/** A path through right angles, their corners rounded. */
function rounded(points: readonly [number, number][], radius: number): string {
  let d = `M${points[0]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [[ax, ay], [x, y], [bx, by]] = points.slice(i - 1, i + 2);
    const before = Math.abs(x - ax) + Math.abs(y - ay);
    const after = Math.abs(bx - x) + Math.abs(by - y);
    const r = Math.min(radius, before / 2, after / 2);
    const from = [x - Math.sign(x - ax) * r, y - Math.sign(y - ay) * r];
    const to = [x + Math.sign(bx - x) * r, y + Math.sign(by - y) * r];
    d += `L${from}Q${x},${y} ${to}`;
  }
  return `${d}L${points[points.length - 1]}`;
}

/** Every technology in three rows: attack, gold and science. */
@customElement("ef-tech-tree")
export class TechTree extends PanelElement {
  @state() private pointed: TechId | null = null;
  /** Picked by touch, where there is no hovering. */
  @state() private picked: TechId | null = null;
  @state() private slim = SLIM_MIN;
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
          style="width:${this.left(AGES.length)}px;height:${HEIGHT}px"
        >
          <div class="ef-age-heads">
            ${AGES.map((_, age) => this.heading(age, hub.age))}
          </div>
          ${PATHS.map((_, row) => this.row(row))} ${this.edges(states, path)}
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

  // ---- Places ----

  private left(age: number): number {
    const open = age > this.hub!.age ? OPEN_W - this.slim : 0;
    return LABEL_W + age * this.slim + open;
  }

  private width(age: number): number {
    return age === this.hub!.age ? OPEN_W : this.slim;
  }

  /** Where a line meets a technology: its card, or just its icon. */
  private side(age: number, side: -1 | 1): number {
    const half = age === this.hub!.age ? (OPEN_W - GAP_X) / 2 : SEAL / 2 + 5;
    return this.left(age) + this.width(age) / 2 + side * half;
  }

  /** Straight along a row; between rows, through the gaps around the cards. */
  private line(from: TechDef, to: TechDef): string {
    const level = (def: TechDef) => HEAD + rowOf(def) * ROW + SEAL_Y;
    const [y, end] = [level(from), level(to)];
    const [start, stop] = [this.side(from.age, 1), this.side(to.age, -1)];
    if (y === end) return `M${start},${y}H${stop}`;
    // Lines that share a gap keep to tracks of their own.
    const track = (age: number, place: number) => {
      const now = this.hub!.age;
      const narrow = age === now || age - 1 === now;
      return this.left(age) + place * (narrow ? 2.5 : 7);
    };
    const near = from.age + 1 === to.age;
    const out = track(from.age + 1, near ? 0 : rowOf(from) === 0 ? -2 : -1);
    const into = near ? out : track(to.age, 1);
    const above = end > y ? rowOf(to) : rowOf(to) + 1;
    const gap =
      HEAD + above * ROW - ROW_GAP / 2 + (rowOf(from) === 0 ? -2.5 : 2.5);
    const corners: [number, number][] = near
      ? [
          [out, y],
          [out, end],
        ]
      : [
          [out, y],
          [out, gap],
          [into, gap],
          [into, end],
        ];
    return rounded([[start, y], ...corners, [stop, end]], 8);
  }

  // ---- Parts ----

  private header(
    hub: PanelHub,
    states: ReadonlyMap<TechId, TechState>,
  ): TemplateResult {
    const own = hub.own!;
    const need = techsToAdvance(own.known, hub.age);
    const now = own.queue.length > 0 ? states.get(own.queue[0])! : null;
    return html`<header class="flex items-center gap-x-5 gap-y-1 px-4 py-2.5">
      <h2 class="panel-title">Technologies</h2>
      <span class="hidden min-w-0 flex-1 truncate text-paper-dim sm:block">
        ${
          now === null
            ? nothing
            : html`<b class="text-paper">${now.def.name}</b> in
                ${clock(now.seconds)}`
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

  private row(row: number): TemplateResult {
    const { name, icon: glyph, color } = PATHS[row];
    return html`<div
      class="ef-path-row"
      style="--c:${color};top:${HEAD + row * ROW - ROW_GAP / 2}px;height:${ROW}px"
    >
      <span class="ef-path-name" style="width:${LABEL_W - 4}px"
        >${icon(glyph, "size-5")}<b>${name}</b></span
      >
    </div>`;
  }

  private heading(age: number, now: number): TemplateResult {
    const def = AGES[age];
    return html`<div
      class="ef-age-head ${age === now ? "ef-age-now" : ""}"
      style="--c:${def.accent};left:${this.left(age) + GAP_X / 2}px;width:${
        this.width(age) - GAP_X
      }px"
      title="Up to ${Math.round(this.hub!.reachShare(age) * 100)}% of the world"
    >
      ${icon(def.icon, age === now ? "size-6" : "size-4.5")}
      <span class="truncate"
        >${age === now ? def.name : def.name.replace(/ Age$/, "")}</span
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
      width=${this.left(AGES.length)}
      height=${HEIGHT}
      fill="none"
      aria-hidden="true"
    >
      ${drawn.map((e) => {
        const to = techDef(e.to);
        const from = techDef(e.from);
        const d = this.line(from, to);
        return svg`<path class="ef-edge ef-edge-${e.kind}" style="--c:${e.color}" d=${d}></path>`;
      })}
    </svg>`;
  }

  private card(
    s: TechState,
    age: number,
    path: ReadonlySet<TechId> | null,
  ): TemplateResult {
    const { def, status } = s;
    const open = def.age === age;
    const [gift] = unlocksOf(def, age);
    const count = eurekaCount(s);
    return html`<button
      class=${classMap({
        "ef-tech": true,
        [`ef-tech-${status}`]: true,
        "ef-tech-slim": !open,
        "ef-tech-off": path !== null && !path.has(def.id) && status !== "known",
      })}
      style="--c:${ageAccent(def.age)};left:${
        this.left(def.age) + GAP_X / 2
      }px;top:${HEAD + rowOf(def) * ROW}px;width:${
        this.width(def.age) - GAP_X
      }px;height:${ROW - ROW_GAP}px"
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
      ${
        open
          ? html`<span class="min-w-0 flex-1">
              <span class="flex items-baseline justify-between gap-1.5">
                <span class="ef-tech-name">${def.name}</span>
                ${
                  status === "known"
                    ? nothing
                    : html`<span class="ef-tech-time"
                        >${clock(s.seconds)}</span
                      >`
                }
              </span>
              <span
                class="ef-tech-gift ${gift?.kind === "wonder" ? "text-gold" : ""}"
                >${
                  gift === undefined || gift.kind === "effect"
                    ? (def.effect ?? bonusesOf(def)[0])
                    : html`${icon(gift.icon, "size-4")}${gift.name}`
                }</span
              >
              ${
                status === "known"
                  ? nothing
                  : html`<span
                      class="ef-tech-eureka ${s.eureka ? "text-gold" : ""}"
                      >${icon(
                        s.eureka ? "check-mark" : "light-bulb",
                        "size-3",
                      )}<span class="truncate">${def.eureka.text}</span>${
                        count === "" ? nothing : html`<b>${count}</b>`
                      }</span
                    >`
              }
            </span>`
          : html`<span class="ef-tech-name">${def.name}</span>`
      }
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
    const missing = def.requires.filter(
      (r) => !own.known.includes(r as TechId),
    );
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
                missing.length > 0
                  ? html`<p class="mt-2 flex items-center gap-2">
                      ${icon("padlock", "size-4 text-paper-dim")}<span
                        >Needs
                        ${missing
                          .map((r) => techDef(r as TechId).name)
                          .join(" and ")}</span
                      >
                    </p>`
                  : nothing
              }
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
      const room = scroll.clientWidth - LABEL_W - OPEN_W;
      const each = Math.floor(room / (AGES.length - 1));
      this.slim = Math.max(SLIM_MIN, Math.min(SLIM_MAX, each));
    };
    fit();
    const age = this.hub!.age;
    // On a phone the age being played comes first; what is behind it is a swipe away.
    void this.updateComplete.then(() => {
      scroll.scrollLeft = this.left(age) - LABEL_W;
    });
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
    const row = def === null ? 0 : rowOf(def) + move[1];
    const next = ALL_TECHS.find((t) => t.age === age && rowOf(t) === row);
    this.querySelector<HTMLElement>(`[data-tech=${next?.id}]`)?.focus();
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-tech-tree": TechTree;
  }
}
