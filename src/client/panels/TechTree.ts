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
import { SPY_AGE } from "@openfront/engine-lib/epoch/Spies";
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
import { ageTitle } from "../ui/ageTitle";
import { icon } from "../ui/Icon";
import { closeButton } from "./bits";
import { PanelElement } from "./PanelElement";
import {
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
import { paintAges } from "./tree/materials";
import { edgeOf, pathOf, sealPath } from "./tree/shapes";
import type { Unknown } from "./tree/UnknownChart";
import "./tree/tree.css";
import "./tree/UnknownChart";

/** Every age is as wide as fits. */
const AGE_MIN = 172;
const AGE_MAX = 300;
/** The names of the rows, kept in view on the left. */
const LABEL_W = 40;
const HEAD = 82;
const ROW = 112;
const HEIGHT = HEAD + PATHS.length * ROW;
const SEAL_R = 27;
/** From the top of a row to the middle of its icons. */
const SEAL_Y = 36;
/** How much of the last age in sight the chart lies over: all of its edge. */
const LAP = 26;
/** The first age that is unknown when a game begins, where the chart begins. */
const CHARTED = 2;
/** The middle of a drawing on the chart is lower than a seal's: it has no name. */
const DRAWN_Y = 46;
const DRAG_PX = 6;

const rowOf = (def: TechDef): number => pathIndex(def.path);

const EDGES = ALL_TECHS.flatMap((def) =>
  def.requires.map((r) => ({ from: techDef(r as TechId), to: def })),
);
const SEALS = AGES.map((_, age) => sealPath(age, SEAL_R));
/** The painted ages, kept for the next time. */
const painted = { canvas: document.createElement("canvas"), key: "" };

/** Every technology in three rows: attack, gold and science. */
@customElement("ef-tech-tree")
export class TechTree extends PanelElement {
  @state() private pointed: TechId | null = null;
  /** Picked by touch, where there is no hovering. */
  @state() private picked: TechId | null = null;
  @state() private wide = AGE_MIN;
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
      ${closeButton(() => hub.close())}
      <div
        class="ef-tree-scroll scroll-thin"
        @scroll=${() => (this.pointed = null)}
        @pointerdown=${this.onPan}
        @pointerleave=${() => (this.pointed = null)}
      >
        <div
          class="ef-tree-ages"
          style="width:${this.left(AGES.length)}px;height:${HEIGHT}px"
        >
          ${this.sheet()} ${this.wires(states, path)}
          ${AGES.slice(0, this.seen + 1).map((_, age) =>
            this.heading(age, own.known),
          )}
          ${this.unknown()}
          ${ALL_TECHS.filter((def) => def.age <= this.seen).map((def) =>
            this.tech(states.get(def.id)!, path),
          )}
          ${this.spine()}
        </div>
      </div>
      ${
        this.picked === null
          ? this.tooltip(states)
          : this.choice(states.get(this.picked)!, states)
      }
    </section>`;
  }

  // ---- Places ----

  /** The last age in sight: the one after the age being played. */
  private get seen(): number {
    return Math.min(LAST_AGE, this.hub!.age + 1);
  }

  private left(age: number): number {
    return LABEL_W + age * this.wide;
  }

  private middle(def: TechDef): readonly [number, number] {
    return [
      this.left(def.age) + this.wide / 2,
      HEAD + rowOf(def) * ROW + SEAL_Y,
    ];
  }

  // ---- Parts ----

  private sheet(): HTMLCanvasElement {
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio));
    const key = `${this.wide} ${dpr}`;
    if (painted.key !== key) {
      painted.key = key;
      const box = { left: LABEL_W, width: this.wide, height: HEIGHT };
      paintAges(painted.canvas, box, dpr);
    }
    return painted.canvas;
  }

  /** Paper over all that is still to be found, torn off as ages pass. */
  private unknown(): TemplateResult {
    const left = this.left(CHARTED) - LAP * 2;
    const gone = this.seen === LAST_AGE;
    const width = this.left(AGES.length) - left;
    return html`<ef-unknown-chart
      class=${gone ? "ef-unknown-gone" : ""}
      style="left:${left}px"
      .width=${width}
      .height=${HEIGHT}
      .from=${gone ? width + LAP : this.left(this.seen + 1) - LAP - left}
      .unknown=${this.charted(left)}
    ></ef-unknown-chart>`;
  }

  private charted(left: number): Unknown {
    const at = (def: TechDef) => {
      const [x, y] = this.middle(def);
      const lower = def.age < CHARTED ? 0 : DRAWN_Y - SEAL_Y;
      return { id: def.id as TechId, x: x - left, y: y + lower };
    };
    return {
      places: ALL_TECHS.filter((def) => def.age >= CHARTED).map(at),
      trails: EDGES.filter(({ to }) => to.age >= CHARTED).map(
        ({ from, to }) => {
          const [a, b] = [at(from), at(to)];
          const clear = Math.min(66, this.wide * 0.3);
          const start = a.x + (from.age < CHARTED ? SEAL_R + 8 : clear);
          const end = b.x - clear;
          // It wanders a little, each its own way.
          const bend =
            16 * Math.sin(from.age * 5 + rowOf(from) * 2 + rowOf(to));
          const m = (start + end) / 2;
          return `M${start},${a.y}C${m - 10},${a.y - bend} ${m + 10},${b.y + bend} ${end},${b.y}`;
        },
      ),
    };
  }

  private spine(): TemplateResult {
    return html`<div class="ef-spine" style="width:${LABEL_W}px">
      ${PATHS.map(
        ({ name, icon: glyph, color }, row) =>
          html`<span
            style="--c:${color};top:${HEAD + row * ROW - 10}px;height:${ROW}px"
            >${icon(glyph, "size-5")}<b>${name}</b></span
          >`,
      )}
    </div>`;
  }

  private heading(age: number, known: readonly TechId[]): TemplateResult {
    const now = this.hub!.age;
    const need = techsToAdvance(known, age);
    return html`<div
      class="ef-age ${age === now ? "ef-age-now" : ""}"
      data-age=${age}
      style="left:${this.left(age)}px;width:${this.wide}px"
    >
      <h3>
        ${icon(AGES[age].icon, "size-6")} ${ageTitle(age, this.wide < 240)}
        ${
          age === SPY_AGE
            ? html`<span class="ef-age-spies" data-tip="Scouts can now spy"
                >${icon("spy", "size-4")}</span
              >`
            : nothing
        }
      </h3>
      ${
        age === now && age < LAST_AGE
          ? html`<p>
              ${Array.from(
                { length: TECHS_TO_ADVANCE },
                (_, i) =>
                  html`<i
                    class=${i < TECHS_TO_ADVANCE - need ? "on" : ""}
                  ></i>`,
              )}
              ${need} more ${need === 1 ? "opens" : "open"} the
              ${AGES[age + 1].name}
            </p>`
          : nothing
      }
    </div>`;
  }

  /** What leads to what, drawn in each age the way that age draws lines. */
  private wires(
    states: ReadonlyMap<TechId, TechState>,
    path: ReadonlySet<TechId> | null,
  ): TemplateResult {
    const edge = (age: number) =>
      age < 0
        ? ([
            [0, 0],
            [0, HEIGHT],
          ] as const)
        : edgeOf(age, this.left(age + 1), HEIGHT);
    const drawn = EDGES.map(({ from, to }) => {
      const s = states.get(to.id as TechId)!;
      const [x0, y0] = this.middle(from);
      const [x1, y1] = this.middle(to);
      const [a, b] = [x0 + SEAL_R + 8, x1 - SEAL_R - 8];
      const m = (a + b) / 2;
      const kind = path?.has(to.id as TechId)
        ? "lit"
        : s.status === "known"
          ? "known"
          : s.order > 0
            ? "next"
            : states.get(from.id as TechId)!.status === "known"
              ? "ready"
              : "far";
      return {
        from,
        to,
        kind,
        z: ["far", "ready", "known", "next", "lit"].indexOf(kind),
        d:
          y0 === y1
            ? `M${a},${y0}H${b}`
            : `M${a},${y0}C${m + 14},${y0} ${m - 14},${y1} ${b},${y1}`,
      };
    }).sort((a, b) => a.z - b.z);
    return html`<svg
      class="ef-wires ${path === null ? "" : "ef-wires-dim"}"
      width=${this.left(AGES.length)}
      height=${HEIGHT}
      fill="none"
      aria-hidden="true"
    >
      ${AGES.map(
        (_, age) =>
          svg`<clipPath id="ef-age-${age}"><path
            d="${pathOf([...edge(age - 1), ...edge(age).toReversed()])}Z"
          ></path></clipPath>`,
      )}
      ${AGES.slice(0, this.seen + 1).map(
        (_, age) =>
          svg`<g data-age=${age} clip-path="url(#ef-age-${age})">${drawn
            .filter((e) => e.from.age === age || e.to.age === age)
            .map(
              (e) =>
                svg`<g class="ef-wire ef-wire-${e.kind}" style="--c:${PATHS[rowOf(e.from)].color}"><path d=${e.d}></path><path d=${e.d}></path></g>`,
            )}</g>`,
      )}
    </svg>`;
  }

  private tech(s: TechState, path: ReadonlySet<TechId> | null): TemplateResult {
    const { def, status } = s;
    const learning = status === "researching";
    const share = status === "known" ? 0 : s.have / Math.max(1, s.cost);
    return html`<button
      class=${classMap({
        "ef-tech": true,
        [`ef-tech-${status}`]: true,
        "ef-tech-far": def.age > this.hub!.age,
        "ef-tech-off": path !== null && !path.has(def.id) && status !== "known",
      })}
      style="--c:${PATHS[rowOf(def)].color};left:${this.left(def.age)}px;top:${
        HEAD + rowOf(def) * ROW
      }px;width:${this.wide}px;height:${ROW}px"
      data-tech=${def.id}
      data-age=${def.age}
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
      <span class="ef-seal">
        <svg viewBox="-36 -36 72 72" aria-hidden="true">
          <path d=${SEALS[def.age]}></path>
          ${
            share > 0 || learning
              ? svg`<path class="ef-seal-done" pathLength="100" stroke-dasharray="${(share * 100).toFixed(1)} 100" d=${SEALS[def.age]}></path>`
              : nothing
          }
        </svg>
        ${icon(def.icon, "size-7")}
        ${s.order > 1 ? html`<b class="ef-seal-order">${s.order}</b>` : nothing}
      </span>
      <span class="ef-tech-name age-title" data-age=${def.age}
        >${def.name}</span
      >
      ${
        learning
          ? html`<span class="ef-tech-time">${clock(s.seconds)}</span>`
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
                path.length > 1 && total < 3600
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

  private choice(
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
      const each = Math.floor((scroll.clientWidth - LABEL_W) / AGES.length);
      this.wide = Math.max(AGE_MIN, Math.min(AGE_MAX, each));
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
    const age =
      def === null ? this.hub!.age : Math.min(this.seen, def.age + move[0]);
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
