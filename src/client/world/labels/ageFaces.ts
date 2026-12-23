import "@fontsource/caesar-dressing/400.css";
import "@fontsource/cinzel/700.css";
import "@fontsource/orbitron/700.css";
import "@fontsource/oswald/600.css";
import "@fontsource/pirata-one/400.css";
import "@fontsource/righteous/400.css";
import "@fontsource/ultra/400.css";
import { AGES } from "@openfront/engine-api/epoch/Ages";
import { ROMAN } from "./Glyphs";

/** Lettering of each age, and its size beside the others'. */
const FACES: readonly { font: string; scale: number }[] = [
  { font: '"Caesar Dressing"', scale: 0.98 },
  { font: '700 "Cinzel"', scale: 0.9 },
  { font: '"Pirata One"', scale: 1.16 },
  { font: "", scale: 1 },
  { font: '"Ultra"', scale: 0.84 },
  { font: '600 "Oswald"', scale: 0.96 },
  { font: '"Righteous"', scale: 0.98 },
  { font: '700 "Orbitron"', scale: 0.86 },
];

/** For a canvas: `weight size family`, the plain letters behind them. */
const canvasFont = (font: string, size: number): string => {
  const [, weight, family] = /^(\d+ )?(.*)$/.exec(font)!;
  return `${weight ?? ""}${size}px ${family === "" ? "" : `${family}, `}${ROMAN}`;
};

export interface AgeFace {
  id: string;
  scale: number;
  font(size: number): string;
}

export const AGE_FACES: readonly AgeFace[] = AGES.map((age, i) => ({
  id: age.id,
  scale: FACES[i].scale,
  font: (size: number) => canvasFont(FACES[i].font, size),
}));

const ready = new Set<number>();
const asked = new Set<number>();

/** The age's lettering, or null while it is on its way. */
export function ageFace(age: number): AgeFace | null {
  if (ready.has(age)) return AGE_FACES[age];
  if (!asked.has(age)) {
    asked.add(age);
    void document.fonts.load(AGE_FACES[age].font(56), "Aa").then(
      () => ready.add(age),
      () => {},
    );
  }
  return null;
}
