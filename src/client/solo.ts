import type { CivId } from "@openfront/engine-api/epoch/Civs";
import { GameType } from "@openfront/engine-api/game/GameTypes";
import type { GameStartInfo } from "@openfront/engine-api/Schemas";
import { type RoomSettings, toGameConfig } from "@openfront/shared/Protocol";
import { customAlphabet } from "nanoid";

const newId = customAlphabet(
  "123456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ",
  8,
);

/** The start of a game against the AI, played on this page alone. */
export function soloStart(
  settings: RoomSettings,
  username: string,
  civ: CivId | null,
): GameStartInfo {
  return {
    gameID: newId(),
    lobbyCreatedAt: Date.now(),
    config: toGameConfig(settings, GameType.Singleplayer),
    players: [
      {
        clientID: newId(),
        username: username || "Leader",
        clanTag: null,
        isLobbyCreator: true,
        civ: civ ?? undefined,
      },
    ],
  };
}
