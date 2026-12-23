import { civDef } from "@openfront/engine-api/epoch/Civs";
import {
  BRANCHES,
  canAdopt,
  DOCTRINES,
  type DoctrineDef,
  type DoctrineId,
} from "@openfront/engine-api/epoch/Doctrines";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import {
  html,
  nothing,
  type PropertyValues,
  svg,
  type TemplateResult,
} from "lit";
import { customElement, state } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import { closeButton, meter } from "./bits";
import { PanelElement } from "./PanelElement";
import { clock } from "./research";

const BRANCH_W = 200;
const WIDTH = BRANCH_W * BRANCHES.length;
const HEIGHT = 662;
/** Middle of each tier's seals, the first at the foot of the tree. */
const TIER_Y = [502, 352, 226, 88];
const ROOT = { x: WIDTH / 2, y: 622 };

const ALL = DOCTRINES as readonly (DoctrineDef & { id: DoctrineId })[];

function place(def: DoctrineDef): { x: number; y: number } {
  const branch = BRANCHES.findIndex((b) => b.id === def.branch);
  const twins = ALL.filter(
    (d) => d.branch === def.branch && d.tier === def.tier,
  );
  const side = twins.findIndex((d) => d.id === def.id) - (twins.length - 1) / 2;
  return { x: (branch + 0.5) * BRANCH_W + side * 98, y: TIER_Y[def.tier] };
}

function bough(
  a: { x: number; y: number },
  b: { x: number; y: number },
): string {
  const rise = (a.y - b.y) * 0.5;
  return `M${a.x},${a.y}C${a.x},${a.y - rise} ${b.x},${b.y + rise} ${b.x},${b.y}`;
}

/** Five branches of one tree, grown with culture. */
@customElement("ef-doctrines")
export class Doctrines extends PanelElement {
  /** Just adopted: its seal is struck. */
  @state() private struck: DoctrineId | null = null;
  private shown = false;

  render() {
    const hub = this.hub;
    const own = hub?.own;
    if (hub === null || own === null || own === undefined) return nothing;
    if (hub.open !== "doctrines") return nothing;
    const adopted = new Set(own.doctrines);
    const points = own.doctrinePoints;
    const civ = hub.mine?.civ;
    const left =
      (own.cultureNext - own.cultureStored) / Math.max(0.05, own.culture);
    return html`<section
      class="ef-window panel"
      style="width:${WIDTH + 24}px"
      role="dialog"
      aria-label="Doctrines"
      tabindex="-1"
    >
      <header class="flex items-center gap-4 px-4 py-2.5">
        <h2 class="panel-title">Doctrines</h2>
        <span
          class="flex items-center gap-1.5 font-bold text-culture"
          title="Culture per second"
          >${icon("laurels", "size-4")}${own.culture.toFixed(1)}</span
        >
        <b class="text-gold sm:hidden"
          >${points > 0 ? `Choose ${points === 1 ? "one" : points}` : ""}</b
        >
        <span class="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
          ${
            points > 0
              ? html`<b class="text-gold"
                  >${
                    points === 1
                      ? "Choose one doctrine"
                      : `Choose ${points} doctrines`
                  }</b
                >`
              : html`<span class="w-40"
                    >${meter(
                      own.cultureStored / own.cultureNext,
                      "var(--color-culture)",
                    )}</span
                  ><span class="text-paper-dim">Next in ${clock(left)}</span>`
          }
        </span>
        <span class="ml-auto sm:ml-0">${closeButton(() => hub.close())}</span>
      </header>
      <div class="hairline"></div>
      <div class="ef-window-scroll scroll-thin">
        <div
          class="relative mx-auto"
          style="width:${WIDTH}px;height:${HEIGHT}px"
        >
          ${this.boughs(adopted)}
          <span class="ef-root" style="left:${ROOT.x}px;top:${ROOT.y}px"
            >${icon(civ === undefined ? "laurels" : civDef(civ).icon, "size-10")}</span
          >
          ${BRANCHES.map((b, i) => {
            const grown = own.doctrines.filter(
              (id) => ALL.find((d) => d.id === id)!.branch === b.id,
            ).length;
            return html`<div
              class="ef-branch"
              style="--c:${b.color};--g:${grown / 5};left:${i * BRANCH_W}px;width:${BRANCH_W}px"
            >
              <span>${b.name}</span>
            </div>`;
          })}
          ${ALL.map((def) => this.seal(def, adopted, points))}
        </div>
      </div>
    </section>`;
  }

  private boughs(adopted: ReadonlySet<DoctrineId>): TemplateResult {
    const lines = ALL.flatMap((def) => {
      const to = place(def);
      const color = BRANCHES.find((b) => b.id === def.branch)!.color;
      const from = def.tier === 0 ? [null] : def.requires;
      return from.map((r) => ({
        d: bough(r === null ? ROOT : place(ALL.find((d) => d.id === r)!), to),
        color,
        grown:
          adopted.has(def.id) && (r === null || adopted.has(r as DoctrineId)),
        width: 9 - def.tier * 1.7,
      }));
    }).sort((a, b) => Number(a.grown) - Number(b.grown));
    return html`<svg
      class="absolute inset-0"
      width=${WIDTH}
      height=${HEIGHT}
      fill="none"
      stroke-linecap="round"
      aria-hidden="true"
    >
      ${lines.map(
        (l) =>
          svg`<path d=${l.d} stroke="#0d1215" stroke-width=${l.width + 3}></path><path d=${l.d} stroke=${l.grown ? l.color : "#453a2b"} stroke-width=${l.width}></path><path d=${l.d} stroke=${l.grown ? "rgb(255 246 224 / .45)" : "rgb(220 192 138 / .22)"} stroke-width="1"></path>`,
      )}
    </svg>`;
  }

  private seal(
    def: DoctrineDef & { id: DoctrineId },
    adopted: ReadonlySet<DoctrineId>,
    points: number,
  ): TemplateResult {
    const { x, y } = place(def);
    const color = BRANCHES.find((b) => b.id === def.branch)!.color;
    const crown = def.tier === 3;
    const size = crown ? 76 : def.tier === 1 ? 50 : 56;
    const status = adopted.has(def.id)
      ? "adopted"
      : !canAdopt(def.id, adopted)
        ? "closed"
        : points > 0
          ? "ready"
          : "open";
    return html`<button
      class="ef-doctrine ef-doctrine-${status} ${
        crown ? "ef-doctrine-crown" : ""
      } ${this.struck === def.id ? "ef-struck" : ""}"
      style="--c:${color};left:${x}px;top:${y - size / 2}px;width:${
        def.tier === 1 ? 98 : 176
      }px"
      aria-disabled=${status !== "ready"}
      aria-label="${def.name}, ${status}"
      @click=${() => {
        if (status !== "ready") return;
        this.struck = def.id;
        this.hub?.adopt(def.id);
      }}
    >
      <span class="ef-doctrine-seal" style="width:${size}px;height:${size}px"
        >${icon(def.icon, crown ? "size-11" : "size-7.5")}</span
      >
      <span class="ef-doctrine-label">
        <b>${def.name}</b>
        <span
          >${[def.effect, ...describeMods(def.mods ?? {})]
            .filter(Boolean)
            .join(", ")}</span
        >
      </span>
    </button>`;
  }

  protected updated(changed: PropertyValues): void {
    super.updated(changed);
    const root = this.querySelector<HTMLElement>(".ef-window");
    if (root === null) {
      this.shown = false;
      this.struck = null;
      return;
    }
    if (this.shown) return;
    this.shown = true;
    root.focus({ preventScroll: true });
    const scroll = this.querySelector<HTMLElement>(".ef-window-scroll")!;
    // On a phone, open at the branch grown most.
    const grown = BRANCHES.map(
      (b) =>
        this.hub!.own!.doctrines.filter(
          (id) => ALL.find((d) => d.id === id)!.branch === b.id,
        ).length,
    );
    const branch = grown.indexOf(Math.max(...grown));
    scroll.scrollLeft = (branch + 0.5) * BRANCH_W - scroll.clientWidth / 2;
    scroll.scrollTop = scroll.scrollHeight;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-doctrines": Doctrines;
  }
}
