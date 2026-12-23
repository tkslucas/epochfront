import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { Config } from "@openfront/engine-lib/configuration/Config";
import { upgradeGains } from "../src/client/hud/upgrades";
import type { GameView, UnitView } from "../src/client/view";

/** One building of ours, its neighborhood and the bonuses we hold. */
function gains(
  type: UnitType,
  level: number,
  {
    adjacent = 0,
    mods = {} as Record<string, number>,
    turns = [] as string[],
  } = {},
  more?: number,
): string[] {
  const owner = {
    mod: (key: string) => mods[key] ?? 0,
    epoch: () => ({ turns }),
    units: () => [unit],
  };
  const unit = {
    id: () => 1,
    type: () => type,
    level: () => level,
    owner: () => owner,
    isUnderConstruction: () => false,
  };
  const game = {
    config: () => Config.prototype,
    epoch: { own: { adjacency: { 1: adjacent } } },
  };
  return upgradeGains(
    game as unknown as GameView,
    unit as unknown as UnitView,
    more,
  );
}

describe("what an upgrade adds", () => {
  test("science and gold count the neighborhood and the owner's bonuses", () => {
    expect(gains(UnitType.Campus, 1)).toEqual(["+1.7 science per second"]);
    expect(
      gains(UnitType.Campus, 1, { adjacent: 1, mods: { science: 1 } }),
    ).toEqual(["+4.6 science per second"]);
    expect(gains(UnitType.Factory, 2, {}, 5)[0]).toBe("+1.10K gold per second");
  });

  test("commerce sends more caravans, industry more trains", () => {
    expect(gains(UnitType.Factory, 1)[1]).toMatch(/^\+\d+% caravans$/);
    const lines = gains(UnitType.Factory, 1, { turns: ["industrialization"] });
    expect(lines[1]).toMatch(/^\+\d+% trains$/);
  });

  test.each([
    [UnitType.City, /maximum troops/],
    [UnitType.Port, /trade ships/],
    [UnitType.MissileSilo, /2 strikes ready at once, up from 1/],
    [UnitType.SAMLauncher, /2 missiles ready at once, up from 1/],
  ])("%s says what it is for", (type, words) => {
    expect(gains(type, 1)[0]).toMatch(words);
  });

  test("a fort has no levels to add", () => {
    expect(gains(UnitType.DefensePost, 1)).toEqual([]);
  });
});
