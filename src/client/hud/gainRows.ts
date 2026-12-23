import { html, nothing, type TemplateResult } from "lit";
import type { Gain } from "./trade";

/** Amounts under one another, what they are beside them. */
export function gainRows(
  gains: readonly Gain[],
  faint = false,
): TemplateResult | typeof nothing {
  if (gains.length === 0) return nothing;
  return html`<div class="hud-gains ${faint ? "opacity-60" : ""}">
    ${gains.map(
      ({ amount, label }) =>
        html`${amount === "" ? nothing : html`<b>${amount}</b>`}<span
            class=${amount === "" ? "col-span-2" : ""}
            >${label}</span
          >`,
    )}
  </div>`;
}
