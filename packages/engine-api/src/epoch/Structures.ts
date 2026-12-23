import { UnitType } from "../game/GameTypes";
import type { TechId } from "./Techs";

/** What a technology makes of a building. */
interface Turn {
  tech: TechId;
  icon?: string;
  name: string;
  does: string;
}

export interface BuildingDef {
  type: UnitType;
  icon: string;
  /** Its name in each age; the last one lasts. */
  names: readonly string[];
  /** Age its first name belongs to. */
  from: number;
  /** What it does, in one line. */
  does: string;
  group: "district" | "unit" | "space" | "military" | "strike";
  /** In the order they come; the last one known counts. */
  turns?: readonly Turn[];
  /** Stays off the build bar until it is known. */
  late?: true;
}

/** Build bar order. */
export const BUILDINGS: readonly BuildingDef[] = [
  {
    type: UnitType.City,
    icon: "house",
    from: 0,
    names: ["Town", "Walled town", "City", "Metropolis", "Megacity"],
    does: "Raises maximum troops, adds a little science",
    group: "district",
  },
  {
    type: UnitType.Factory,
    icon: "two-coins",
    from: 0,
    names: ["Commerce"],
    does: "Gold, and caravans that trade with nearby cities and ports",
    group: "district",
    turns: [
      {
        tech: "roads",
        name: "Commerce",
        does: "Gold, and coaches on stone roads: twice what caravans carry, faster and farther",
      },
      {
        tech: "industry",
        icon: "factory",
        name: "Industry",
        does: "Gold, and railways: trains carry the most, fastest, any distance",
      },
    ],
  },
  {
    type: UnitType.Port,
    icon: "anchor",
    from: 1,
    names: ["Harbor", "Shipyard", "Seaport", "Container port"],
    does: "Trade ships and warships. Coast only",
    group: "district",
  },
  {
    type: UnitType.DefensePost,
    icon: "white-tower",
    from: 0,
    names: ["Palisade", "Castle", "Star fort", "Bunker", "Hardened bunker"],
    does: "Attackers nearby lose far more and move slowly",
    group: "district",
  },
  {
    type: UnitType.Warship,
    icon: "galleon",
    from: 1,
    names: ["Longship", "Frigate", "Destroyer", "Missile cruiser"],
    does: "Patrols, sinks boats and captures trade. Click one to send it elsewhere",
    group: "unit",
  },
  {
    type: UnitType.Spaceport,
    icon: "rocket-flight",
    from: 3,
    names: ["Spaceport"],
    does: "Three stages of the star voyage. Finish it and you win",
    group: "space",
    late: true,
  },
  {
    type: UnitType.MissileSilo,
    icon: "catapult",
    from: 1,
    names: ["Catapult"],
    does: "Throws stones at a place you pick nearby: forts and troops",
    group: "military",
    turns: [
      {
        tech: "cannon",
        icon: "cannon",
        name: "Cannon",
        does: "Fires at a place you pick, farther off: buildings lose a level too",
      },
      {
        tech: "firebomb",
        icon: "commercial-airplane",
        name: "Airfield",
        does: "Sends planes that drop a line of fire far away",
      },
      {
        tech: "hydrogen_bomb",
        icon: "falling-bomb",
        name: "Missile silo",
        does: "Launches hydrogen bombs and MIRVs, and firebombs still",
      },
    ],
  },
  {
    type: UnitType.SAMLauncher,
    icon: "radar-dish",
    from: 3,
    names: ["Flak battery", "Missile battery"],
    does: "Shoots down bombs and missiles",
    group: "military",
  },
  {
    type: UnitType.AtomBomb,
    icon: "stone-pile",
    from: 1,
    names: ["Fire catapult"],
    does: "Destroys forts and kills troops where it lands",
    group: "strike",
    turns: [
      {
        tech: "cannon",
        icon: "cannon-shot",
        name: "Fire cannon",
        does: "Destroys forts, kills troops, and buildings lose a level",
      },
      {
        tech: "firebomb",
        icon: "fire-bomb",
        name: "Firebomb",
        does: "Planes drop a line of fire. Buildings in it lose a level, troops die, and nobody crosses until it is out",
      },
    ],
  },
  {
    type: UnitType.HydrogenBomb,
    icon: "mushroom-cloud",
    from: 4,
    names: ["Hydrogen bomb"],
    does: "A missile with a blast three times as wide",
    group: "strike",
    late: true,
  },
  {
    type: UnitType.MIRV,
    icon: "missile-swarm",
    from: 4,
    names: ["MIRV"],
    does: "A missile that splits into hundreds, over all the land of one player",
    group: "strike",
    late: true,
  },
];

const BY_TYPE = new Map(BUILDINGS.map((b) => [b.type, b]));
export const buildingDef = (type: UnitType): BuildingDef | undefined =>
  BY_TYPE.get(type);

const TURNS = new Map<TechId, BuildingDef>();
for (const b of BUILDINGS) {
  for (const { tech } of b.turns ?? []) {
    if (!TURNS.has(tech)) TURNS.set(tech, b);
  }
}
/** Technologies that make something else of a building. */
export const TURN_TECHS: ReadonlySet<string> = new Set(TURNS.keys());
export const turnedBy = (tech: TechId): BuildingDef | undefined =>
  TURNS.get(tech);

export interface BuildingLook {
  name: string;
  icon: string;
  does: string;
}

interface Known {
  includes(tech: TechId): boolean;
}

/** How many of its turns a building has taken, for who knows these. */
export const stageOf = (type: UnitType, known: Known): number =>
  (BY_TYPE.get(type)?.turns ?? []).reduce(
    (stage, t, i) => (known.includes(t.tech) ? i + 1 : stage),
    0,
  );

/** A building in this age, for whoever knows these technologies. */
export function lookOf(
  type: UnitType,
  age: number,
  known: Known,
): BuildingLook {
  const def = BY_TYPE.get(type);
  if (def === undefined) return { name: type, icon: "help", does: "" };
  const turn = def.turns?.[stageOf(type, known) - 1];
  if (turn !== undefined) return { ...turn, icon: turn.icon ?? def.icon };
  const i = Math.min(Math.max(0, age - def.from), def.names.length - 1);
  return { name: def.names[i], icon: def.icon, does: def.does };
}

/** Its sign on the map after so many turns. */
export const stageIcon = (type: UnitType, stage: number): string => {
  const def = BY_TYPE.get(type);
  return def?.turns?.[stage - 1]?.icon ?? def?.icon ?? "help";
};

/** What a catapult, a cannon and planes do, by the stage of the launcher. */
export interface WeaponDef {
  /** Tiles between the launcher and the target. */
  reach: number;
  /** Tiles around where it lands, or to each side of the line. */
  radius: number;
  /** Tiles from end to end of a line of bombs; 0 for one spot. */
  line: number;
  /** Share of the troops on a tile that die, and the most of all of them. */
  kills: number;
  most: number;
  /** Buildings other than forts lose a level. */
  wrecks: boolean;
  /** Ticks it burns. */
  burns: number;
  /** Tiles a tick. */
  speed: number;
  gold: number;
}
export const WEAPONS: readonly WeaponDef[] = [
  {
    reach: 80,
    radius: 8,
    line: 0,
    kills: 4,
    most: 0.05,
    wrecks: false,
    burns: 0,
    speed: 3,
    gold: 40_000,
  },
  {
    reach: 150,
    radius: 12,
    line: 0,
    kills: 4,
    most: 0.08,
    wrecks: true,
    burns: 0,
    speed: 6,
    gold: 150_000,
  },
  {
    reach: 400,
    radius: 8,
    line: 84,
    kills: 4,
    most: 0.12,
    wrecks: true,
    burns: 100,
    speed: 7,
    gold: 600_000,
  },
];
/** Silos keep the planes. */
export const weaponOf = (known: Known): WeaponDef =>
  WEAPONS[stageOf(UnitType.AtomBomb, known)];

/** Voyage stages: spaceport level needed, tech that allows it, cost, seconds. */
export const VOYAGE = [
  {
    name: "First orbit",
    tech: "rockets",
    cost: 4_000_000,
    seconds: 30,
  },
  {
    name: "Moon landing",
    tech: "rockets",
    cost: 7_000_000,
    seconds: 45,
  },
  {
    name: "Generation ship",
    tech: "ai",
    cost: 12_000_000,
    seconds: 60,
  },
] as const;
/** After the last stage the ship must stay safe this long. */
export const VOYAGE_COUNTDOWN_SECONDS = 90;
/** Wonders of their own making a player must hold, and for how long, to win by heritage. */
export const HERITAGE_WONDERS = 6;
export const HERITAGE_SECONDS = 180;
