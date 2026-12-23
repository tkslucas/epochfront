import { isDark } from "../utilities/DarkMode";

/** What the map behind the page is drawn with, by day and by night. */
const DAY = {
  ink: "#4a3423",
  sheet: "#ecdfbd",
  halo: "rgb(240 228 198 / 0.8)",
};
const NIGHT = {
  ink: "#a3885a",
  sheet: "#1c2632",
  halo: "rgb(14 21 31 / 0.8)",
};
export const pens = (): typeof DAY => (isDark() ? NIGHT : DAY);

/** Dark or light ink, whichever reads on a color. */
export function inkOn(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const light =
    0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return light > 165 ? "#2b1d10" : "#fbf3df";
}
