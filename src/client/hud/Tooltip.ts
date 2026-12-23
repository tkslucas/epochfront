import { html, LitElement, nothing, type TemplateResult } from "lit";
import { AsyncDirective, directive } from "lit/async-directive.js";
import { customElement, state } from "lit/decorators.js";
import type { ElementPart, PartInfo } from "lit/directive.js";
import { all, type Cleanup, on } from "../Lifecycle";

/** `nothing` and "" leave a line, or the whole tooltip, out. */
export type Said = TemplateResult | string | symbol;
type Content = () => Said;
interface TipOptions {
  /** A tap shows it too, for things that do nothing else when tapped. */
  tap?: boolean;
}

const tips = new WeakMap<Element, { content: Content; tap: boolean }>();
const TIPPED = "data-tipped";

class TipDirective extends AsyncDirective {
  private element: Element | null = null;
  constructor(info: PartInfo) {
    super(info);
  }
  render(_content: Content, _options?: TipOptions) {
    return nothing;
  }
  update(part: ElementPart, [content, options]: [Content, TipOptions?]) {
    this.element = part.element;
    tips.set(part.element, { content, tap: options?.tap ?? false });
    part.element.setAttribute(TIPPED, "");
    return nothing;
  }
  disconnected() {
    if (this.element !== null) shown?.dropped(this.element);
  }
}

/** `<button ${tip(() => "Text")}>`: a tooltip, redrawn while it is open. */
export const tip = directive(TipDirective);

let shown: Tooltip | null = null;
const use = (tooltip: Tooltip): void => {
  shown = tooltip;
};

function find(target: EventTarget | null): Element | null {
  return target instanceof Element
    ? target.closest(`[${TIPPED}],[data-tip]`)
    : null;
}

/** The one tooltip on the page. `data-tip="text"` or `tip()` feeds it. */
@customElement("ef-tooltip")
export class Tooltip extends LitElement {
  @state() private anchor: Element | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastHidden = 0;
  private stop: Cleanup | null = null;

  protected createRenderRoot(): HTMLElement {
    return this;
  }

  connectedCallback(): void {
    super.connectedCallback();
    use(this);
    this.className = "hud-tooltip";
    this.setAttribute("role", "tooltip");
    this.stop = all(
      on(document, "pointerover", (e) => {
        if (e.pointerType === "touch") return;
        const next = find(e.target);
        if (next === this.anchor) return;
        this.hide();
        if (next !== null) this.soon(next);
      }),
      on(document, "pointerdown", (e) => {
        const next = find(e.target);
        const same = next === this.anchor;
        this.hide();
        if (e.pointerType !== "touch" || next === null || same) return;
        if (tips.get(next)?.tap === true) this.show(next);
      }),
      on(document, "focusin", (e) => {
        const next = find(e.target);
        if (next?.matches(":focus-visible")) this.show(next);
      }),
      on(document, "focusout", () => this.hide()),
      on(document, "keydown", () => this.hide()),
    );
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.stop?.();
    clearTimeout(this.timer);
    if (shown === this) shown = null;
  }

  /** Its element left the page. */
  dropped(element: Element): void {
    if (this.anchor === element) this.hide();
  }

  tick(): void {
    if (this.anchor === null) return;
    if (this.anchor.isConnected) this.requestUpdate();
    else this.hide();
  }

  private soon(next: Element): void {
    // Moving along a row of buttons shouldn't wait again at each one.
    const delay = performance.now() - this.lastHidden < 250 ? 0 : 180;
    this.timer = setTimeout(() => this.show(next), delay);
  }

  private show(next: Element): void {
    clearTimeout(this.timer);
    if (next.isConnected) this.anchor = next;
  }

  private hide(): void {
    clearTimeout(this.timer);
    if (this.anchor === null) return;
    this.anchor = null;
    this.lastHidden = performance.now();
  }

  render() {
    if (this.anchor === null) return nothing;
    const content =
      tips.get(this.anchor)?.content() ?? this.anchor.getAttribute("data-tip");
    if (content === nothing || content === null || content === "") {
      return nothing;
    }
    return html`<div class="panel max-w-72 px-3 py-2 text-sm leading-snug">
      ${content}
    </div>`;
  }

  updated(): void {
    this.hidden = this.childElementCount === 0;
    if (this.anchor === null || this.hidden) return;
    const a = this.anchor.getBoundingClientRect();
    // Clear of the whole bar, not only of the button in it.
    const bar = (
      this.anchor.closest(".hud-top, .hud-dock") ?? this.anchor
    ).getBoundingClientRect();
    const t = this.getBoundingClientRect();
    const gap = 8;
    const below = bar.bottom + gap + t.height < window.innerHeight - gap;
    const above = bar.top - gap - t.height > gap;
    // Things in the lower half open upward, over the map.
    const up = above && (bar.top > window.innerHeight / 2 || !below);
    const x = Math.max(
      gap,
      Math.min(
        window.innerWidth - t.width - gap,
        a.left + a.width / 2 - t.width / 2,
      ),
    );
    const y = up
      ? bar.top - gap - t.height
      : Math.min(bar.bottom + gap, window.innerHeight - t.height - gap);
    this.style.transform = `translate(${Math.round(x)}px,${Math.round(Math.max(gap, y))}px)`;
  }
}

/** A tooltip's usual shape: a title with its keys, then lines. */
export function tipCard(
  title: string | TemplateResult,
  lines: readonly Said[],
  ...keys: readonly string[]
): TemplateResult {
  return html`<div class="flex items-center gap-1.5">
      <span class="mr-auto font-title text-base leading-tight">${title}</span>
      ${keys
        .filter((k) => k !== "")
        .map((k) => html`<span class="keycap">${k}</span>`)}
    </div>
    ${lines
      .filter((l) => l !== nothing && l !== "")
      .map((l) => html`<div class="mt-0.5 text-paper-dim">${l}</div>`)}`;
}

/** A label and its amount, aligned at both ends. */
export const tipRow = (
  label: string | TemplateResult,
  value: string | TemplateResult,
): TemplateResult =>
  html`<span class="flex justify-between gap-6"
    ><span>${label}</span><span class="text-paper">${value}</span></span
  >`;
