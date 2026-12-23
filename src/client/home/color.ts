/** Dark or light ink, whichever reads on a color. */
export function inkOn(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const light =
    0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return light > 165 ? "#2b1d10" : "#fbf3df";
}
