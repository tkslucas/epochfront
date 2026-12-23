import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { Config } from "@openfront/engine-lib/configuration/Config";
import type { GameView, PlayerView } from "../view";
import { shipGold, tradeGains } from "./trade";

const config = Object.assign(Object.create(Config.prototype) as Config, {
  _gameConfig: {},
});

/** A world one tile high: we stand at 0, others' harbors at these tiles. */
function world(harbors: readonly number[], turns: string[] = []) {
  const player = (id: number, ports: readonly number[]) =>
    ({
      isMe: () => id === 1,
      isAlive: () => true,
      age: () => 1,
      mod: () => 0,
      epoch: () => ({ turns }),
      hasEmbargo: () => false,
      isFriendly: () => false,
      isLobbyCreator: () => false,
      units: () =>
        ports.map((tile) => ({
          tile: () => tile,
          level: () => 1,
          owner: () => null,
          isUnderConstruction: () => false,
        })),
    }) as unknown as PlayerView;
  const me = player(1, []);
  const game = {
    config: () => config,
    epoch: { own: { tradeRate: 0 } },
    playerViews: () => [me, player(2, harbors)],
    manhattanDist: (a: number, b: number) => Math.abs(a - b),
    x: (t: number) => t,
    y: () => 0,
  } as unknown as GameView;
  return { game, me };
}

describe("what trade brings", () => {
  it("pays more for far harbors, and counts only those seen", () => {
    const gold = (at: number[], seen = (_: number) => 1) => {
      const { game, me } = world(at);
      return shipGold(game, me, 0, seen);
    };
    expect(gold([600])).toBeGreaterThan(2 * gold([150])!);
    expect(gold([600, 150], (x) => (x < 300 ? 1 : 0))).toBe(gold([150]));
    expect(gold([600], () => 0)).toBeNull();
  });

  it("pays more abroad and to allies, and more by train", () => {
    const amounts = (turns: string[]) => {
      const { game, me } = world([], turns);
      return tradeGains(game, me, UnitType.Factory, 0, () => 1).map(
        (g) => g.amount,
      );
    };
    expect(amounts([])).toEqual(["3.00K", "7.50K", "10.5K"]);
    expect(amounts(["roads"])).toEqual(["6.00K", "15.0K", "21.0K"]);
    expect(amounts(["roads", "industry"])).toEqual(["10.0K", "25.0K", "35.0K"]);
  });
});
