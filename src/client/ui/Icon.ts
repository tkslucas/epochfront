import { html, svg, type TemplateResult } from "lit";
import { unsafeSVG } from "lit/directives/unsafe-svg.js";
import { ICONS } from "./icons.gen";

/** An icon by its game-icons name, in the current text color. */
export function icon(name: string, className = "size-5"): TemplateResult {
  return html`<svg
    class="ef-icon ${className}"
    viewBox="0 0 512 512"
    aria-hidden="true"
  >
    ${svg`${unsafeSVG(ICONS[name] ?? ICONS.help)}`}
  </svg>`;
}
