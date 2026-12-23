import { TECHS_TO_ADVANCE } from "@openfront/engine-api/epoch/Ages";
import { HERITAGE_WONDERS } from "@openfront/engine-api/epoch/Structures";
import { html, svg, type SVGTemplateResult, type TemplateResult } from "lit";
import { unsafeSVG } from "lit/directives/unsafe-svg.js";
import { Platform } from "../Platform";
import { spreadTo } from "../ui/gestures";
import { SETTLEMENTS } from "./backdrop/glyphs";
import { coast } from "./coast";
import { ICONS } from "./icons.gen";
import { sheet } from "./modal";

const RED = "#b8443c";
const BLUE = "#3f6fb0";
const INK = "#3b2919";

const town = (
  era: number,
  x: number,
  y: number,
  size: number,
  color: string,
) => {
  const g = SETTLEMENTS[era];
  return svg`<g transform="translate(${x - size / 2} ${y - size}) scale(${size / 24})"
    stroke=${INK} stroke-width="1.4" stroke-linejoin="round" fill="none">
    <path d=${g.body} fill="#f6ecd2"/><path d=${g.roof} fill=${color}/>
    <path d=${g.line ?? ""}/></g>`;
};
const emblem = (name: string, x: number, y: number, r: number, wax: string) =>
  svg`<circle cx=${x} cy=${y} r=${r} fill=${wax}/>
    <circle cx=${x} cy=${y} r=${r - 2.5} fill="none" stroke="#f6ebcd" stroke-width="1.2"/>
    <g fill="#fbf3df" color="#fbf3df" transform="translate(${x - r * 0.6} ${y - r * 0.6}) scale(${(r * 1.2) / 512})">${unsafeSVG(ICONS[name])}</g>`;

const COAST = coast(100, 53, 82, 38, 5.1, 0.8);
const land = () =>
  svg`<path d=${COAST} fill="none" stroke="rgb(125 164 150 / 0.4)" stroke-width="13" stroke-linejoin="round"/>
    <path d=${COAST} fill="#f1e4c1" stroke=${INK} stroke-width="1.3" stroke-linejoin="round"/>`;
/** Half of that land, held by one side. */
const half = (left: boolean, color: string) => {
  const id = left ? "hm-west" : "hm-east";
  const line = "L94 0L101 18L95 34L104 50L97 66L103 84L96 104";
  return svg`<clipPath id=${id}><path d=${left ? `M0 0${line}L0 104z` : `M200 0${line}L200 104z`}/></clipPath>
    <g clip-path="url(#${id})"><path d=${COAST} fill=${color} fill-opacity=".45" stroke=${color} stroke-width="4"/>
    <path d=${`M94 0${line}`} fill="none" stroke=${color} stroke-width="4"/></g>`;
};

const STEPS: readonly {
  title: string;
  text: string;
  art: SVGTemplateResult;
}[] = [
  {
    title: "Claim the land around you",
    text: `${spreadTo("the land beside yours")} and your people spread into it. The more land you hold, the more troops you can raise.`,
    art: svg`${land()}
      <path d=${coast(78, 54, 35, 23, 2.6, 0.8)} fill=${RED} fill-opacity=".45" stroke=${RED} stroke-width="2.2" stroke-linejoin="round"/>
      ${town(0, 78, 66, 26, RED)}
      <path d="M122 44l5 21 5-6.500 8 1z" fill="#fff" stroke=${INK} stroke-width="1.5" stroke-linejoin="round"/>`,
  },
  {
    title: "Learn, and build what you learn",
    text: `The tree has three rows: attack, gold and science. Any ${TECHS_TO_ADVANCE} technologies of an age carry you into the next.`,
    art: svg`<path d="M14 80h172" stroke=${INK} stroke-width="1.4" stroke-dasharray="1 4" stroke-linecap="round"/>
      ${[0, 1, 2, 3, 4].map((era, i) => town(era, 28 + i * 36, 79, 22 + i * 3.6, RED))}`,
  },
  {
    title: "Choose your neighbors",
    text: "Ally, trade or attack. The slider sets how much of your army goes.",
    art: svg`${land()}${half(true, RED)}${half(false, BLUE)}
      ${town(1, 52, 68, 28, RED)}${town(1, 148, 68, 28, BLUE)}
      ${emblem("shaking-hands", 100, 52, 14, "#5b4a37")}`,
  },
  {
    title: "Win one of three ways",
    text: `Hold 65% of the land, finish the star voyage, or build ${HERITAGE_WONDERS} wonders and keep them for three minutes.`,
    art: svg`${emblem("crown", 42, 52, 23, "#9a6b2f")}${emblem("ringed-planet", 100, 48, 27, "#4a3f8a")}${emblem("laurels", 158, 52, 23, "#4b7747")}`,
  },
];

export function howTo(close: () => void): TemplateResult {
  return sheet({
    title: "How to play",
    width: "max-w-3xl",
    onClose: close,
    body: html`<ol class="grid gap-5 sm:grid-cols-2">
        ${STEPS.map(
          ({ title, text, art }) =>
            html`<li>
              <svg viewBox="0 4 200 98" class="hm-plate" aria-hidden="true">
                ${art}
              </svg>
              <h3 class="mt-2.5 font-title text-xl leading-tight">${title}</h3>
              <p class="mt-1 leading-snug text-paper-dim">${text}</p>
            </li>`,
        )}
      </ol>
      <p class="mt-5 text-paper-dim">
        ${
          Platform.isTouch
            ? "Drag to look around, pinch to zoom."
            : html`Drag to look around, scroll to zoom,
                <span class="keycap">Space</span> to switch between the world
                and the flat map.`
        }
      </p>`,
    foot: html`<button class="btn btn-main" @click=${close}>Got it</button>`,
  });
}
