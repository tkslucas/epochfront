/** A made-up shore around (cx, cy): the same every time for a seed. */
export function coast(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
  rough = 1,
): string {
  const n = Math.max(18, Math.round((rx + ry) * 0.9));
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let r = 1;
    for (const [k, amount] of [
      [2, 0.1],
      [3, 0.11],
      [5, 0.08],
      [8, 0.05],
      [13, 0.035],
      [21, 0.025],
    ]) {
      r += rough * amount * Math.sin(a * k + seed * k * 1.7 + seed);
    }
    const x = (cx + Math.cos(a) * rx * r).toFixed(1);
    const y = (cy + Math.sin(a) * ry * r).toFixed(1);
    d += `${i === 0 ? "M" : "L"}${x} ${y}`;
  }
  return `${d}z`;
}
