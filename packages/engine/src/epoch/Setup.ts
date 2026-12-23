import {
  type CivId,
  civDef,
  PLAYER_CIVS,
  RIVAL_CIVS,
} from "@openfront/engine-api/epoch/Civs";
import {
  Cell,
  Nation,
  PlayerID,
  PlayerInfo,
  PlayerType,
} from "@openfront/engine-api/game/GameTypes";
import type { Nation as ManifestNation } from "@openfront/engine-api/game/MapFiles";
import type { GameStartInfo } from "@openfront/engine-api/Schemas";
import type { PseudoRandom } from "@openfront/engine-lib/PseudoRandom";

/** Modern countries on the real maps, and who they are here. */
const COUNTRY_CIVS: Record<string, CivId> = {
  Egypt: "egypt",
  Iraq: "babylon",
  Iran: "persia",
  India: "india",
  China: "china",
  Japan: "japan",
  "South Korea": "korea",
  Korea: "korea",
  Mongolia: "mongolia",
  Norway: "vikings",
  Denmark: "vikings",
  Sweden: "vikings",
  England: "england",
  "United Kingdom": "england",
  France: "france",
  Germany: "germany",
  Spain: "spain",
  Portugal: "portugal",
  Turkey: "ottomans",
  Türkiye: "ottomans",
  Russia: "russia",
  Ethiopia: "ethiopia",
  Mexico: "aztecs",
  Peru: "inca",
  Brazil: "brazil",
  "United States": "america",
  USA: "america",
};

/**
 * Gives every human one of the three peoples to play, shared if they like, and
 * every nation a rival of its own.
 */
export function assignCivs(
  gameStart: GameStartInfo,
  humans: readonly PlayerInfo[],
  nations: readonly Nation[],
  random: PseudoRandom,
): Map<PlayerID, CivId> {
  const civs = new Map<PlayerID, CivId>();
  humans.forEach((h, i) => {
    const wanted = gameStart.players[i]?.civ;
    civs.set(h.id, wanted ?? random.randElement([...PLAYER_CIVS]));
  });
  const free = new Set<CivId>(RIVAL_CIVS);
  const take = (id: PlayerID, civ: CivId): void => {
    civs.set(id, civ);
    free.delete(civ);
  };
  for (const n of nations) {
    const match = COUNTRY_CIVS[n.playerInfo.name];
    if (match !== undefined && free.has(match)) take(n.playerInfo.id, match);
  }
  for (const n of nations) {
    if (civs.has(n.playerInfo.id)) continue;
    take(
      n.playerInfo.id,
      random.randElement(free.size > 0 ? [...free] : [...RIVAL_CIVS]),
    );
  }
  return civs;
}

/**
 * Nations of a generated world, named after their civilization, on spots
 * drawn from the world's; the spots left over are the humans' to pick.
 */
export function worldNations(
  gameStart: GameStartInfo,
  spots: readonly ManifestNation[],
  humans: readonly PlayerInfo[],
  random: PseudoRandom,
): { nations: Nation[]; civs: Map<PlayerID, CivId>; starts: Cell[] } {
  const wanted = gameStart.config.nations;
  const count = Math.min(
    typeof wanted === "number" ? wanted : 0,
    Math.max(0, spots.length - humans.length),
  );
  const cells = random
    .shuffleArray([...spots])
    .map((s) => new Cell(s.coordinates![0], s.coordinates![1]));
  const unnamed = cells
    .slice(0, count)
    .map(
      (cell) =>
        new Nation(
          cell,
          new PlayerInfo("", PlayerType.Nation, null, random.nextID()),
        ),
    );
  const civs = assignCivs(gameStart, humans, unnamed, random);
  const nations = unnamed.map((n) => {
    const { id } = n.playerInfo;
    const { name } = civDef(civs.get(id)!);
    return new Nation(
      n.spawnCell,
      new PlayerInfo(name, PlayerType.Nation, null, id),
    );
  });
  return { nations, civs, starts: cells.slice(count) };
}
