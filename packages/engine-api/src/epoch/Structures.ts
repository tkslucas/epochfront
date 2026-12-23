import { UnitType } from "../game/GameTypes";
import { AGES } from "./Ages";

/** What a technology makes of a building. */
interface Turn {
  tech: "iron_working" | "industrialization" | "nuclear_fission";
  icon?: string;
  /** As in BuildingDef, from the technology's age on. */
  names: readonly string[];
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
  group: "unit" | "district" | "military" | "strike";
  turn?: Turn;
  /** The technology that puts another in its place. */
  until?: "nuclear_fission";
}

/** Build bar order. */
export const BUILDINGS: readonly BuildingDef[] = [
  {
    type: UnitType.City,
    icon: "house",
    from: 0,
    names: [
      "Village",
      "City-state",
      "Walled town",
      "City",
      "Industrial city",
      "Metropolis",
      "Megacity",
    ],
    does: "Raises maximum troops, adds a little science",
    group: "district",
  },
  {
    type: UnitType.Campus,
    icon: "open-book",
    from: 0,
    names: [
      "Elders' hall",
      "Academy",
      "Monastery school",
      "University",
      "Institute",
      "Laboratory",
      "Research center",
    ],
    does: "Science. Better near mountains and natural wonders",
    group: "district",
  },
  {
    type: UnitType.Factory,
    icon: "two-coins",
    from: 1,
    names: [
      "Agora",
      "Guildhall",
      "Exchange",
      "Trading house",
      "Stock exchange",
      "Trade tower",
    ],
    does: "Gold. Better near luxuries, cities and the coast",
    group: "district",
    turn: {
      tech: "industrialization",
      icon: "factory",
      names: ["Factory", "Assembly plant", "Industrial complex"],
      does: "Gold, and railways that link nearby cities and ports",
    },
  },
  {
    type: UnitType.Port,
    icon: "anchor",
    from: 1,
    names: [
      "Harbor",
      "Cog haven",
      "Shipyard",
      "Steam docks",
      "Seaport",
      "Container port",
    ],
    does: "Trade ships and warships. Coast only",
    group: "district",
  },
  {
    type: UnitType.Spaceport,
    icon: "rocket-flight",
    from: 6,
    names: ["Spaceport"],
    does: "Three stages of the star voyage. Finish it and you win",
    group: "district",
  },
  {
    type: UnitType.DefensePost,
    icon: "white-tower",
    from: 0,
    names: [
      "Palisade",
      "Fort",
      "Castle",
      "Star fort",
      "Redoubt",
      "Bunker",
      "Hardened bunker",
    ],
    does: "Attackers nearby lose far more and move slowly",
    group: "military",
    turn: {
      tech: "iron_working",
      names: [
        "Catapult fort",
        "Trebuchet castle",
        "Bombard fort",
        "Gun redoubt",
        "Howitzer bunker",
        "Rocket bunker",
      ],
      does: "Attackers nearby lose far more. Your own attacks nearby hit harder, and enemy forts there count half",
    },
  },
  {
    type: UnitType.Warship,
    icon: "galleon",
    from: 3,
    names: ["Frigate", "Ironclad", "Destroyer", "Missile cruiser"],
    does: "Patrols, sinks boats and captures trade. Click one to send it elsewhere",
    group: "unit",
  },
  {
    type: UnitType.MissileSilo,
    icon: "commercial-airplane",
    from: 5,
    names: ["Airfield", "Air base"],
    does: "Launches air strikes",
    group: "military",
    turn: {
      tech: "nuclear_fission",
      icon: "falling-bomb",
      names: ["Missile silo"],
      does: "Launches atom bombs",
    },
  },
  {
    type: UnitType.SAMLauncher,
    icon: "radar-dish",
    from: 5,
    names: ["Flak battery", "Missile battery"],
    does: "Shoots down air strikes and missiles",
    group: "military",
  },
  {
    type: UnitType.Bomber,
    icon: "bomber",
    from: 5,
    names: ["Air strike"],
    does: "Hits a small area. Levels a building down",
    group: "strike",
    until: "nuclear_fission",
  },
  {
    type: UnitType.AtomBomb,
    icon: "nuclear-bomb",
    from: 6,
    names: ["Atom bomb"],
    does: "Destroys everything in a wide area",
    group: "strike",
  },
];

/** OpenFront's bigger bombs: here one kind of strike grows with the game. */
export const LEFT_OUT: ReadonlySet<UnitType> = new Set([
  UnitType.HydrogenBomb,
  UnitType.MIRV,
]);

const BY_TYPE = new Map(BUILDINGS.map((b) => [b.type, b]));
export const buildingDef = (type: UnitType): BuildingDef | undefined =>
  BY_TYPE.get(type);

const TURNS = new Map(
  BUILDINGS.flatMap((b) => (b.turn === undefined ? [] : [[b.turn.tech, b]])),
);
/** Technologies that make something else of a building. */
export const TURN_TECHS: ReadonlySet<string> = new Set(TURNS.keys());
export const turnedBy = (tech: string): BuildingDef | undefined =>
  TURNS.get(tech as Turn["tech"]);

export interface BuildingLook {
  name: string;
  icon: string;
  does: string;
}

/** A building as it is in this age, before or after its technology. */
export function buildingLook(
  type: UnitType,
  age: number,
  turned: boolean,
): BuildingLook {
  const def = BY_TYPE.get(type);
  if (def === undefined) return { name: type, icon: "help", does: "" };
  const { turn } = def;
  const now = turned && turn !== undefined ? turn : def;
  // The turned names end with the last age.
  const from = now === turn ? AGES.length - now.names.length : def.from;
  const i = Math.min(Math.max(0, age - from), now.names.length - 1);
  return { name: now.names[i], icon: now.icon ?? def.icon, does: now.does };
}

/** The same, for whoever knows these technologies. */
export const lookOf = (
  type: UnitType,
  age: number,
  known: { includes(tech: string): boolean },
): BuildingLook => {
  const turn = BY_TYPE.get(type)?.turn;
  return buildingLook(
    type,
    age,
    turn !== undefined && known.includes(turn.tech),
  );
};

/** Voyage stages: spaceport level needed, tech that allows it, cost, seconds. */
export const VOYAGE = [
  {
    name: "First orbit",
    tech: "rocketry",
    cost: 4_000_000,
    seconds: 30,
  },
  {
    name: "Moon landing",
    tech: "rocketry",
    cost: 7_000_000,
    seconds: 45,
  },
  {
    name: "Generation ship",
    tech: "rocketry",
    cost: 12_000_000,
    seconds: 60,
  },
] as const;
/** After the last stage the ship must stay safe this long. */
export const VOYAGE_COUNTDOWN_SECONDS = 90;
/** Wonders to hold, and for how long, to win by heritage. */
export const HERITAGE_WONDERS = 8;
export const HERITAGE_SECONDS = 180;
