import { PLAYER_CIVS } from "@openfront/engine-api/epoch/Civs";
import {
  defaultRoomSettings,
  RoomSettingsSchema,
} from "@openfront/shared/Protocol";
import { openSession, soloSeat } from "./game";

/** Development shortcut: /?solo&size=small&seed=7&speed=blitz&civ=brazil */
export function quickStart(query: URLSearchParams): void {
  const seed = Number(query.get("seed") ?? Math.floor(Math.random() * 2 ** 31));
  const base = defaultRoomSettings(seed);
  const settings = RoomSettingsSchema.parse({
    ...base,
    map: query.get("map") ?? base.map,
    nations: Number(query.get("nations") ?? base.nations),
    tribes: Number(query.get("tribes") ?? base.tribes),
    difficulty: query.get("difficulty") ?? base.difficulty,
    speed: query.get("speed") ?? base.speed,
    fog: query.get("fog") !== "off",
    world: {
      seed,
      kind: query.get("kind") ?? base.world.kind,
      size: query.get("size") ?? base.world.size,
    },
  });
  const civ = PLAYER_CIVS.find((id) => id === query.get("civ")) ?? null;
  const session = openSession(soloSeat(settings, "Tester", civ), {
    onError: (message, detail) => console.error(message, detail),
    onExit: () => location.assign("/"),
  });
  Object.assign(window, { session });
  session.join();
}
