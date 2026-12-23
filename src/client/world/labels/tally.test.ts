import { describe, expect, it } from "vitest";
import { roughTroops, Tally } from "./tally";

describe("troop counts on the map", () => {
  it("says two figures", () => {
    const of = (n: number) => roughTroops(n * 10);
    expect(of(83_900)).toBe("84K");
    expect(of(132_400)).toBe("130K");
    expect(of(100_000)).toBe("100K");
    expect(of(9_430)).toBe("9.4K");
    expect(of(20_040)).toBe("20K");
    expect(of(1_260_000)).toBe("1.3M");
    expect(of(947)).toBe("950");
    expect(of(0)).toBe("0");
  });

  it("waits for the others, but not in a battle", () => {
    const tally = new Tally();
    tally.update(500_000, 1);
    tally.update(560_000, 1);
    expect(tally.text).toBe("50K");
    tally.update(560_000, 2);
    expect(tally.text).toBe("56K");
    tally.update(300_000, 2);
    expect(tally.text).toBe("30K");
  });
});
