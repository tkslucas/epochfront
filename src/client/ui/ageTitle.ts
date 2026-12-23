import { AGES } from "@openfront/engine-api/epoch/Ages";
import { html, type TemplateResult } from "lit";

/** An age's name in its own lettering, the one its people wear on the map. */
export const ageTitle = (age: number, short = false): TemplateResult =>
  html`<span class="age-title" data-age=${age}
    >${short ? AGES[age].name.replace(/ Age$/, "") : AGES[age].name}</span
  >`;
