import { TECHS_TO_ADVANCE } from "@openfront/engine-api/epoch/Ages";
import { HERITAGE_WONDERS } from "@openfront/engine-api/epoch/Structures";
import { html, LitElement } from "lit";
import { customElement } from "lit/decorators.js";
import { Platform } from "../Platform";
import { icon } from "../ui/Icon";

const PAGE: readonly (readonly [icon: string, title: string, text: string])[] =
  [
    [
      "flying-flag",
      "Grow",
      "{take} The slider sets how many troops go. Troops come back fastest around half of your maximum, so don't sit on a full army.",
    ],
    [
      "hammer-nails",
      "Build",
      "Pick a building, then a place on your land. The numbers by the cursor say what the place adds: campuses like mountains, markets like luxuries and the coast.",
    ],
    [
      "erlenmeyer",
      "Learn",
      `Science researches technologies. Learn ${TECHS_TO_ADVANCE} of an age to enter the next. Do what a technology's eureka asks and part of it is free.`,
    ],
    [
      "drama-masks",
      "Lead",
      "Culture earns doctrines, which last the whole game. Each new age also banks a golden age, to call when it counts.",
    ],
    [
      "shaking-hands",
      "Deal",
      "{menu} a rival to ally, trade or threaten. Break an alliance and everyone hits you harder for a while.",
    ],
    [
      "laurels-trophy",
      "Win",
      `Hold 65% of the land, or finish the star voyage, or hold ${HERITAGE_WONDERS} wonders for three minutes.`,
    ],
  ];

/** The whole game on one page. */
@customElement("ef-how-to-play")
export class HowToPlay extends LitElement {
  protected createRenderRoot() {
    return this;
  }

  render() {
    const touch = Platform.isTouch;
    const menu = touch ? "Tap" : "Right-click";
    const take = touch
      ? "Tap land beside yours, then the middle button, to take it."
      : "Click land beside yours to take it.";
    return html`<div class="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      ${PAGE.map(
        ([glyph, title, text]) =>
          html`<div class="flex gap-3">
            <span class="seal size-10 text-brass-light"
              >${icon(glyph, "size-6")}</span
            >
            <div>
              <h3 class="font-title text-xl leading-tight">${title}</h3>
              <p class="mt-0.5 leading-snug text-paper-dim">
                ${text.replace("{menu}", menu).replace("{take}", take)}
              </p>
            </div>
          </div>`,
      )}
    </div>`;
  }
}
