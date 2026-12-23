import type { CivDef, CivId } from "@openfront/engine-api/epoch/Civs";
import { html, nothing, type TemplateResult } from "lit";
import { ALL_CIVS, civEffects, civSeal } from "./civs";
import { icon } from "./icon";
import { sheet } from "./modal";

export interface PickerOptions {
  chosen: string | null;
  /** Peoples others in the room lead, by whom. */
  taken?: ReadonlyMap<string, string>;
  pick(civ: CivId | null): void;
  close(): void;
}

/** All the peoples, to scan or to browse. */
export function civPicker(o: PickerOptions): TemplateResult {
  const choose = (civ: CivId | null) => {
    o.pick(civ);
    o.close();
  };
  return sheet({
    title: "Choose your people",
    width: "max-w-6xl",
    onClose: o.close,
    body: html`<div
      class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      <button
        class="hm-civ col-span-full"
        style="--c:#b08d57"
        aria-pressed=${o.chosen === null}
        @click=${() => choose(null)}
      >
        ${civSeal(null, "size-12")}
        <span class="min-w-0 flex-1">
          <span class="font-title text-xl leading-tight">Surprise me</span>
          <span class="block text-sm text-paper-dim">
            A different people each game, never one that is taken
          </span>
        </span>
        ${chosenMark(o.chosen === null)}
      </button>
      ${ALL_CIVS.map((civ) =>
        card(civ, o.chosen === civ.id, o.taken?.get(civ.id), () =>
          choose(civ.id as CivId),
        ),
      )}
    </div>`,
  });
}

const chosenMark = (on: boolean) =>
  on
    ? html`<span class="text-brass-light"
        >${icon("check-mark", "size-4")}</span
      >`
    : nothing;

function card(
  civ: CivDef,
  chosen: boolean,
  taker: string | undefined,
  pick: () => void,
): TemplateResult {
  return html`<button
    class="hm-civ"
    style="--c:${civ.color}"
    aria-pressed=${chosen}
    ?disabled=${taker !== undefined && !chosen}
    @click=${pick}
  >
    ${civSeal(civ, "size-12")}
    <span class="min-w-0 flex-1">
      <span class="flex items-baseline gap-2">
        <span class="font-title text-xl leading-tight">${civ.name}</span>
        <span class="truncate font-title text-[0.95rem] text-paper-dim italic"
          >${taker !== undefined && !chosen ? `Led by ${taker}` : civ.trait}</span
        >
      </span>
      <span class="mt-0.5 block text-sm leading-snug text-paper/85">
        ${civEffects(civ).map((line) => html`<span class="block">${line}</span>`)}
      </span>
    </span>
    ${chosenMark(chosen)}
  </button>`;
}
