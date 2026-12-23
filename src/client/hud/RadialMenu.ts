import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { html, nothing, svg, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { unsafeSVG } from "lit/directives/unsafe-svg.js";
import {
  CloseViewEvent,
  ContextMenuEvent,
  ShowBuildMenuEvent,
  TouchLongPressStartEvent,
} from "../InputHandler";
import { on } from "../Lifecycle";
import { ICONS } from "../ui/icons.gen";
import type { PlayerView } from "../view";
import { OpenDiplomacyEvent } from "./events";
import { emblem, nameOf } from "./format";
import { HudElement } from "./HudElement";
import {
  buildItems,
  centerItem,
  type RadialItem,
  type RadialTarget,
  rootItems,
  strikeItems,
  type Tone,
} from "./radialItems";

type Level = "root" | "build" | "strike";
const MIDDLE = 37;
const INNER = 43;
const REFRESH_MS = 500;
const TONES: Record<Tone, string> = {
  plain: "var(--color-paper)",
  good: "var(--color-good)",
  bad: "#f08d79",
  gold: "var(--color-gold)",
};
/** A slice never grows past a quarter: two items aren't two halves. */
const WIDEST = Math.PI / 2;

/** One slice of the ring, clockwise from the top. */
function slice(from: number, to: number, inner: number, outer: number): string {
  // Straight gaps: the angle that keeps 3 px is wider near the middle.
  const gap = 1.5;
  const at = (r: number, a: number) =>
    `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
  const [oa, ob] = [from + gap / outer, to - gap / outer];
  const [ia, ib] = [from + gap / inner, to - gap / inner];
  const far = ob - oa > Math.PI ? 1 : 0;
  return `M${at(outer, oa)}A${outer} ${outer} 0 ${far} 1 ${at(outer, ob)}L${at(inner, ib)}A${inner} ${inner} 0 ${far} 0 ${at(inner, ia)}Z`;
}

/** What can be done with the tile that was right-clicked or tapped. */
@customElement("ef-radial-menu")
export class RadialMenu extends HudElement {
  /** Lies over the map, under the rest of the HUD, while the menu is open. */
  @property({ attribute: false }) backdrop: HTMLElement;
  @state() private target: RadialTarget | null = null;
  @state() private level: Level = "root";
  @state() private pointed: string | null = null;
  @state() private sure: string | null = null;
  private x = 0;
  private y = 0;
  /** The request on its way; replaced or dropped when the menu closes. */
  private request: object | null = null;
  private askedAt = 0;
  private pressed = false;

  protected start(): void {
    this.listen(ContextMenuEvent, (e) => this.open(e.x, e.y, "root"));
    this.listen(ShowBuildMenuEvent, (e) => this.open(e.x, e.y, "build"));
    this.listen(TouchLongPressStartEvent, (e) => {
      // With warships, a long press starts selecting them.
      if ((this.me?.units(UnitType.Warship).length ?? 0) === 0) {
        this.open(e.x, e.y, "root");
      }
    });
    this.listen(CloseViewEvent, () => this.close());
    this.keep(
      on(this.backdrop, "contextmenu", (e) => {
        e.preventDefault();
        this.emit(new ContextMenuEvent(e.clientX, e.clientY));
      }),
      on(
        window,
        "pointerdown",
        (e) => {
          const inside = this.contains(e.target as Node);
          if (inside) this.pressed = true;
          else if (this.target !== null) this.close();
        },
        true,
      ),
    );
  }

  get isOpen(): boolean {
    return this.target !== null;
  }

  private open(x: number, y: number, level: Level): void {
    const { game, me } = this;
    const { transform } = this.context.stage;
    this.close();
    if (me === null || game.inSpawnPhase()) return;
    const cell = transform.screenToWorldCoordinates(x, y);
    if (!game.isValidCoord(cell.x, cell.y)) return;
    const tile = game.ref(cell.x, cell.y);
    if (game.isSpectator()) {
      const owner = game.owner(tile);
      if (owner.isPlayer()) {
        this.emit(new OpenDiplomacyEvent(owner as PlayerView));
      }
      return;
    }
    [this.x, this.y, this.level] = [x, y, level];
    this.pressed = false;
    this.ask(tile);
  }

  private ask(tile: number): void {
    const { me, game } = this;
    if (me === null) return;
    const request = (this.request ??= {});
    this.askedAt = performance.now();
    me.actions(tile)
      .then((actions) => {
        if (this.request !== request) return;
        const owner = game.owner(tile);
        this.target = {
          context: this.context,
          me,
          tile,
          owner: owner.isPlayer() ? (owner as PlayerView) : null,
          actions,
        };
        // Someone else's land has nothing of ours to build.
        if (this.level === "build" && owner !== me) this.level = "root";
      })
      .catch((e: unknown) => console.warn(e));
  }

  close(): void {
    this.request = null;
    this.target = null;
    this.pointed = this.sure = null;
  }

  tick(): void {
    if (this.target === null) return;
    if (performance.now() - this.askedAt > REFRESH_MS) {
      this.ask(this.target.tile);
    }
    super.tick();
  }

  private choose(item: RadialItem): void {
    // The tap that opened the menu can end on one of its slices.
    if (!this.pressed || item.disabled) return;
    if (item.confirm && this.sure !== item.id) {
      this.sure = item.id;
      this.pointed = item.id;
      return;
    }
    this.sure = null;
    if (item.open !== undefined) {
      this.level = item.open;
      this.pointed = null;
      return;
    }
    const event = item.run;
    this.close();
    if (event !== undefined) this.emit(event);
  }

  updated(): void {
    this.backdrop.hidden = this.target === null;
  }

  render() {
    const t = this.target;
    if (t === null) return nothing;
    const items = {
      root: rootItems,
      build: buildItems,
      strike: strikeItems,
    }[this.level](t);
    const inner =
      this.level === "root" ? INNER : INNER + (items.length > 9 ? 22 : 8);
    const outer = inner + 62;
    const room = outer + 34;
    const x = Math.max(room, Math.min(window.innerWidth - room, this.x));
    const y = Math.max(room, Math.min(window.innerHeight - room, this.y));
    const center: RadialItem =
      this.level === "root"
        ? centerItem(t)
        : { id: "back", label: "Back", icon: "plain-arrow" };
    const step = Math.min((2 * Math.PI) / Math.max(1, items.length), WIDEST);
    // A full ring puts its first slice on top; a few items gather there.
    const full = items.length * step > 6.28;
    const first = -(full ? 1 : items.length) * (step / 2);
    const said = [...items, center].find((i) => i.id === this.pointed);
    return html`<div
      class="hud-radial"
      role="menu"
      style="left:${x}px;top:${y}px"
      @contextmenu=${(e: Event) => {
        e.preventDefault();
        this.close();
      }}
    >
      <svg
        width=${outer * 2}
        height=${outer * 2}
        viewBox="${-outer} ${-outer} ${outer * 2} ${outer * 2}"
      >
        ${full ? svg`<circle class="hud-radial-bed" r=${outer - 0.5}></circle>` : nothing}
        ${items.map((item, i) =>
          this.slice(item, first + i * step, step, inner, outer),
        )}
        ${this.middle(center, inner)}
      </svg>
      <div class="hud-radial-name panel" style="bottom:${outer + 6}px">
        ${
          said?.detail ??
          (t.owner === null
            ? t.context.game.isLand(t.tile)
              ? "Wilderness"
              : "Open water"
            : html`${emblem(t.owner, "xs")}${nameOf(t.owner)}`)
        }
      </div>
    </div>`;
  }

  private point = (id: string | null) => (e: PointerEvent) => {
    // A lifted finger "leaves" too; that isn't a change of mind.
    if (e.pointerType === "touch") return;
    this.pointed = id;
    if (id !== this.sure) this.sure = null;
  };

  private events(item: RadialItem) {
    return {
      click: (e: Event) => {
        e.stopPropagation();
        this.choose(item);
      },
      key: (e: KeyboardEvent) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        this.pressed = true;
        this.choose(item);
      },
    };
  }

  private slice(
    item: RadialItem,
    from: number,
    step: number,
    inner: number,
    outer: number,
  ): TemplateResult {
    const mid = from + step / 2;
    const r = (inner + outer) / 2 + 1;
    const [cx, cy] = [r * Math.sin(mid), -r * Math.cos(mid)];
    const sure = this.sure === item.id;
    const { click, key } = this.events(item);
    return svg`<g
      class="hud-slice ${item.disabled ? "off" : ""} ${sure ? "sure" : ""}"
      role="menuitem"
      tabindex=${item.disabled ? -1 : 0}
      aria-disabled=${!!item.disabled}
      aria-label=${item.detail ?? item.label}
      style="color:${TONES[item.tone ?? "plain"]}"
      @click=${click}
      @keydown=${key}
      @pointerenter=${this.point(item.id)}
      @pointerleave=${this.point(null)}
    >
      <path d=${slice(from, from + step, inner, outer)}></path>
      ${glyph(item.icon, cx, cy - 7, 23)}
      <text x=${cx} y=${cy + 19}>${sure ? "Sure?" : item.label}</text>
    </g>` as unknown as TemplateResult;
  }

  private middle(item: RadialItem, inner: number): TemplateResult {
    const { click, key } = this.events(item);
    const back = item.id === "back";
    return svg`<g
      class="hud-slice hud-middle ${item.disabled ? "off" : ""}"
      role="menuitem"
      tabindex="0"
      aria-disabled=${!!item.disabled}
      aria-label=${item.detail ?? item.label}
      style="color:${TONES[item.tone ?? "plain"]}"
      @click=${
        back
          ? (e: Event) => {
              e.stopPropagation();
              this.level = "root";
              this.pointed = null;
            }
          : click
      }
      @keydown=${key}
      @pointerenter=${this.point(item.id)}
      @pointerleave=${this.point(null)}
    >
      <circle r=${Math.min(MIDDLE, inner - 4)}></circle>
      <g transform=${back ? "rotate(90 0 -7)" : nothing}>
        ${glyph(item.icon, 0, -7, 26)}
      </g>
      <text y="20">${item.label}</text>
    </g>` as unknown as TemplateResult;
  }
}

const glyph = (name: string, x: number, y: number, size: number) =>
  svg`<svg x=${x - size / 2} y=${y - size / 2} width=${size} height=${size}
    viewBox="0 0 512 512">${unsafeSVG(ICONS[name] ?? ICONS.help)}</svg>`;
