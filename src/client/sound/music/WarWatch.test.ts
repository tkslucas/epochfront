import { describe, expect, it } from "vitest";
import { WarWatch } from "./WarWatch";

/** How often the answer changes while `heat` is watched ten times a second. */
function turns(seconds: number, heat: (at: number) => number) {
  const watch = new WarWatch();
  const changes: { at: number; war: boolean }[] = [];
  let war = false;
  for (let at = 0; at < seconds; at += 0.1) {
    const now = watch.watch(heat(at), at);
    if (now !== war) changes.push({ at: Math.round(at), war: (war = now) });
  }
  return changes;
}

describe("WarWatch", () => {
  it("ignores a skirmish and a short raid", () => {
    expect(turns(120, () => 0.1)).toEqual([]);
    expect(turns(120, (at) => (at % 30 < 2 ? 1 : 0))).toEqual([]);
  });

  it("stays at war through attacks that come and go", () => {
    expect(turns(300, (at) => (at % 20 < 5 ? 0.5 : 0))).toEqual([
      { at: 3, war: true },
    ]);
  });

  it("ends after a long calm, and never within a minute", () => {
    expect(turns(300, (at) => (at < 100 ? 0.5 : 0))).toEqual([
      { at: 3, war: true },
      { at: 125, war: false },
    ]);
    expect(turns(300, (at) => (at < 5 ? 0.5 : 0))).toEqual([
      { at: 3, war: true },
      { at: 63, war: false },
    ]);
  });
});
