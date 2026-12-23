import { html, type TemplateResult } from "lit";
import { AsyncDirective, directive } from "lit/async-directive.js";
import type { ElementPart } from "lit/directive.js";
import { icon } from "./icon";

/** Shows its <dialog> as a modal while it is on the page. */
class ModalDirective extends AsyncDirective {
  private dialog: HTMLDialogElement | null = null;
  render() {}
  update(part: ElementPart) {
    const dialog = part.element as HTMLDialogElement;
    if (this.dialog === dialog) return;
    this.dialog = dialog;
    queueMicrotask(() => {
      if (dialog.isConnected && !dialog.open) dialog.showModal();
    });
  }
  disconnected() {
    this.dialog?.close();
  }
  reconnected() {
    this.dialog?.showModal();
  }
}
const modal = directive(ModalDirective);

export interface SheetOptions {
  title: string;
  body: unknown;
  foot?: unknown;
  /** Tailwind width class. */
  width?: string;
  onClose(): void;
  /** Without the cross, for a question that needs an answer. */
  bare?: boolean;
}

/** A panel over the page: Escape, the cross or a click outside closes it. */
export function sheet(o: SheetOptions): TemplateResult {
  const outside = (e: PointerEvent) => {
    if (e.target === e.currentTarget) o.onClose();
  };
  return html`<dialog
    class="hm-sheet ${o.width ?? "max-w-lg"}"
    aria-label=${o.title}
    ${modal()}
    @cancel=${(e: Event) => {
      if (e.target !== e.currentTarget) return;
      e.preventDefault();
      o.onClose();
    }}
    @pointerdown=${outside}
  >
    <div class="panel hm-sheet-box">
      <header class="flex items-center gap-3 px-5 pt-4 pb-3">
        <h2 class="panel-title flex-1">${o.title}</h2>
        ${
          o.bare === true
            ? null
            : html`<button
                class="btn btn-quiet -mr-2 size-9 min-h-0 p-0"
                aria-label="Close"
                @click=${o.onClose}
              >
                ${icon("cancel", "size-4")}
              </button>`
        }
      </header>
      <div class="hairline"></div>
      <div class="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">
        ${o.body}
      </div>
      ${
        o.foot === undefined
          ? null
          : html`<div class="hairline"></div>
              <footer class="flex items-center justify-end gap-2 px-5 py-3">
                ${o.foot}
              </footer>`
      }
    </div>
  </dialog>`;
}
