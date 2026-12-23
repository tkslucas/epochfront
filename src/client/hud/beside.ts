/** Moves a fixed box beside a point, on the side with room. */
export function beside(
  box: HTMLElement,
  x: number,
  y: number,
  aside: number,
): void {
  const { offsetWidth: w, offsetHeight: h } = box;
  const left = x + aside + w > window.innerWidth;
  const top = Math.max(56, Math.min(y + 18, window.innerHeight - h - 8));
  box.style.transform = `translate(${Math.round(
    left ? x - aside - w : x + aside,
  )}px,${Math.round(top)}px)`;
}
