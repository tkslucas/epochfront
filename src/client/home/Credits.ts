import { html, type TemplateResult } from "lit";
import { LICENSES, PIECES } from "../sound/music/pieces";
import { sheet } from "./modal";

export const SOURCE = "https://github.com/tkslucas/epochfront/tree/three-paths";

const link = (href: string, text: string) =>
  html`<a class="hm-link" href=${href} target="_blank" rel="noopener"
    >${text}</a
  >`;

const row = (what: string, who: unknown) =>
  html`<dt class="hm-label pt-0.5">${what}</dt>
    <dd>${who}</dd>`;

/** A line for each source, with its pieces. */
function music(): TemplateResult[] {
  const sources = [...new Set(PIECES.map((p) => p.by))];
  return sources.map((by) => {
    const pieces = PIECES.filter((p) => p.by === by);
    const { license } = pieces[0];
    return html`<p class="mb-1">
      ${pieces.map((p, i) => [i > 0 ? ", " : "", link(p.page, p.title)])}:
      ${by}, ${link(LICENSES[license], license)}
    </p>`;
  });
}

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
      ${row("Music", music())}
      ${row(
        "Cues",
        html`Made with
        ${link("https://github.com/sgossner/VSCO-2-CE", "VSCO 2 Community Edition")}
        by Versilian Studios`,
      )}
      ${row(
        "Icons",
        html`${link("https://game-icons.net", "game-icons.net")} contributors,
        ${link("https://creativecommons.org/licenses/by/3.0/", "CC BY 3.0")}`,
      )}
      ${row(
        "Type",
        html`IM Fell English by Igino Marini and Alegreya Sans by Juan Pablo del
        Peral, with Caesar Dressing, Pirata One, Oswald, and Orbitron, all under
        the ${link("https://openfontlicense.org", "Open Font License")}`,
      )}
    </dl>`,
  });
}
