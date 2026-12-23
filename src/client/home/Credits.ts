import { html, type TemplateResult } from "lit";
import { sheet } from "./modal";

export const SOURCE = "https://github.com/tkslucas/epochfront/tree/three-paths";

const link = (href: string, text: string) =>
  html`<a class="hm-link" href=${href} target="_blank" rel="noopener"
    >${text}</a
  >`;

const row = (what: string, who: unknown) =>
  html`<dt class="hm-label pt-0.5">${what}</dt>
    <dd>${who}</dd>`;

export function credits(close: () => void): TemplateResult {
  return sheet({
    title: "Credits",
    onClose: close,
    body: html`<dl
      class="grid gap-x-5 gap-y-3 leading-snug sm:grid-cols-[7rem_1fr]"
    >
      ${row(
        "Engine",
        html`Built on
        ${link("https://github.com/openfrontio/OpenFrontIO", "OpenFront")}, ©
        OpenFront and Contributors, under
        ${link("https://www.gnu.org/licenses/agpl-3.0.html", "AGPL-3.0")}.
        Epochfront is its own project, not made or endorsed by OpenFront.`,
      )}
      ${row("Source", link(SOURCE, "github.com/tkslucas/epochfront"))}
      ${row(
        "Maps, sounds",
        html`Real places and some sounds by OpenFront,
        ${link("https://creativecommons.org/licenses/by-sa/4.0/", "CC BY-SA 4.0")}`,
      )}
      ${row(
        "Icons",
        html`${link("https://game-icons.net", "game-icons.net")} contributors,
        ${link("https://creativecommons.org/licenses/by/3.0/", "CC BY 3.0")}`,
      )}
      ${row(
        "Type",
        html`IM Fell English by Igino Marini and Alegreya Sans by Juan Pablo del
        Peral, with Caesar Dressing, Cinzel, Pirata One, Oswald, Righteous and
        Orbitron, all under the
        ${link("https://openfontlicense.org", "Open Font License")}. Ultra by
        Astigmatic, Apache License 2.0`,
      )}
    </dl>`,
  });
}
