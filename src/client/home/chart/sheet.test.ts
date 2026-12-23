import { describe, expect, it } from "vitest";
import { drawSheet, type Land, type Paper } from "./sheet";

/** Snowy land in the middle of the sea. */
function island(): Land {
  const [width, height] = [120, 60];
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 15; y < 45; y++) {
    for (let x = 40; x < 80; x++) {
      rgba.fill(240, (y * width + x) * 4, (y * width + x + 1) * 4);
    }
  }
  return { rgba, width, height };
}
const paper: Paper = {
  width: 360,
  height: 180,
  dpr: 1,
  night: false,
  quiet: [],
};

describe("the chart on a game's card", () => {
  it("is the same every time, and darker by night", () => {
    const day = drawSheet(island(), paper);
    expect(drawSheet(island(), paper)).toEqual(day);
    const night = drawSheet(island(), { ...paper, night: true });
    const red = (s: typeof day) => s.pixels[(90 * 360 + 180) * 4];
    expect(red(night)).toBeLessThan(red(day) / 2);
  });

  it("draws mountains on land and creatures at sea, clear of the tags", () => {
    const quiet = [[250, 0, 360, 70]] as const;
    const { peaks, seas } = drawSheet(island(), { ...paper, quiet });
    expect(peaks.length).toBeGreaterThan(5);
    expect(seas.length).toBeGreaterThan(0);
    for (const [x, y, half] of seas) {
      expect(x + half < 250 || y - half > 70).toBe(true);
      for (const [px, py] of peaks) {
        expect(Math.hypot(px - x, py - y)).toBeGreaterThan(half);
      }
    }
  });

  it("copes with a map that is all sea or all land", () => {
    const [width, height] = [40, 20];
    const sea = { rgba: new Uint8Array(width * height * 4), width, height };
    expect(drawSheet(sea, paper).peaks).toEqual([]);
    const land = { ...sea, rgba: sea.rgba.slice().fill(255) };
    expect(drawSheet(land, paper).seas).toEqual([]);
  });
});
