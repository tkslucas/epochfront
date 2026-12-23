import type { CivId } from "@openfront/engine-api/epoch/Civs";
import { html, type TemplateResult } from "lit";
import { CHOICES, civEffects, civSeal } from "./civs";
import { sheet } from "./modal";

/** The three countries side by side, each named with its path. */
export function civChoice(
  chosen: string | null,
  pick: (civ: CivId) => void,
): TemplateResult {
  return html`<div class="hm-civs" role="group" aria-label="Your country">
    ${CHOICES.map(
      ({ id, civ, path }) =>
        html`<button
          class="hm-civ"
          style="--c:${path.color}"
          aria-pressed=${chosen === id}
          @click=${() => pick(id)}
        >
          ${civSeal(civ, "size-12")}
          <span class="font-title text-xl leading-none">${civ.name}</span>
          <b class="hm-path">${path.name}</b>
        </button>`,
    )}
  </div>`;
}

export interface PickerOptions {
  chosen: string | null;
  pick(civ: CivId): void;
  close(): void;
}

/** The same choice in a lobby, with what each country gives. */
export function civPicker(o: PickerOptions): TemplateResult {
  return sheet({
    title: "Choose your country",
    width: "max-w-2xl",
    onClose: o.close,
    body: html`<div class="grid gap-2 sm:grid-cols-3">
      ${CHOICES.map(
        ({ id, civ, path }) =>
          html`<button
            class="hm-civ"
            style="--c:${path.color}"
            aria-pressed=${o.chosen === id}
            @click=${() => {
              o.pick(id);
              o.close();
            }}
          >
            ${civSeal(civ, "size-14")}
            <span class="font-title text-2xl leading-none">${civ.name}</span>
            <b class="hm-path">${path.name}</b>
            <span class="text-sm leading-snug text-paper/85">
              ${civEffects(civ).map(
                (line) => html`<span class="block">${line}</span>`,
              )}
            </span>
          </button>`,
      )}
    </div>`,
  });
}
