import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { GameUpdateType } from "@openfront/engine-api/game/GameUpdates";
import { EventBus } from "@openfront/shared/EventBus";
import { expect, it } from "vitest";
import { PlaySoundEffectEvent } from "../sound/Sounds";
import type { GameView } from "../view";
import { SoundEffectController } from "./SoundEffectController";

const [me, rival, other] = [2, 2, 0].map((age) => ({ age: () => age }));

/** What is heard of a shell, by who fires it at whom, tick after tick. */
function heard(shots: { from: typeof me; at: typeof me; tick: number }[]) {
  const bus = new EventBus();
  const sounds: string[] = [];
  bus.on(PlaySoundEffectEvent, (e) => sounds.push(e.effect));
  let now = shots[0];
  const unit = (type: UnitType, owner: typeof me, target?: number) => ({
    type: () => type,
    owner: () => owner,
    isActive: () => true,
    createdAt: () => (type === UnitType.Shell ? now.tick : 0),
    tile: () => 1,
    targetUnitId: () => target,
  });
  const game = {
    ticks: () => now.tick,
    myPlayer: () => me,
    updatesSinceLastTick: () => ({ [GameUpdateType.Unit]: [{ id: 1 }] }),
    unit: (id: number) =>
      id === 1
        ? unit(UnitType.Shell, now.from)
        : unit(UnitType.Warship, now.at),
    nearbyUnits: () => [{ unit: unit(UnitType.Warship, now.from, 2) }],
  };
  const controller = new SoundEffectController(
    game as unknown as GameView,
    bus,
  );
  for (now of shots) controller.tick();
  return sounds;
}

it("lets us hear our ships and those that shoot at them, not other fights", () => {
  expect(heard([{ from: me, at: rival, tick: 1 }])).toEqual(["warship-shot"]);
  expect(heard([{ from: rival, at: me, tick: 1 }])).toEqual(["warship-shot"]);
  expect(heard([{ from: rival, at: other, tick: 1 }])).toEqual([]);
  expect(heard([{ from: other, at: me, tick: 1 }])).toEqual([
    "catapult-launch",
  ]);
});

it("does not play a whole fleet at once", () => {
  const shot = { from: me, at: rival };
  const ticks = [1, 2, 3, 8];
  expect(heard(ticks.map((tick) => ({ ...shot, tick })))).toHaveLength(2);
});
