import { UnitType } from "../game/GameTypes";

export interface BuildingDef {
  type: UnitType;
  icon: string;
  /** Its name in each age; the last one lasts. */
  names: readonly string[];
  /** Age its first name belongs to. */
  from: number;
  /** What it does, in one line. */
  does: string;
  group: "district" | "military" | "strike";
}

/** Build bar order. */
export const BUILDINGS: readonly BuildingDef[] = [
  {
    type: UnitType.City,
    icon: "huts-village",
    from: 0,
    names: [
      "Village",
      "City-state",
      "Walled town",
      "City",
      "Industrial city",
      "Metropolis",
      "Megacity",
      "Arcology",
    ],
    does: "Raises maximum troops, adds a little science",
    group: "district",
  },
  {
    type: UnitType.Campus,
    icon: "bookshelf",
    from: 0,
    names: [
      "Elders' hall",
      "Academy",
      "Monastery school",
      "University",
      "Institute",
      "Laboratory",
      "Research center",
      "Quantum lab",
    ],
    does: "Science. Better near mountains and natural wonders",
    group: "district",
  },
  {
    type: UnitType.Monument,
    icon: "obelisk",
    from: 0,
    names: [
      "Standing stones",
      "Theater",
      "Cathedral",
      "Opera house",
      "Museum",
      "Broadcast hall",
      "Arts center",
      "Holo-theater",
    ],
    does: "Culture. Better near wonders and cities",
    group: "district",
  },
  {
    type: UnitType.Market,
    icon: "scales",
    from: 1,
    names: [
      "Agora",
      "Guildhall",
      "Exchange",
      "Trading house",
      "Stock exchange",
      "Trade tower",
      "Digital exchange",
    ],
    does: "Gold. Better near luxuries, cities and the coast",
    group: "district",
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
      "Autonomous port",
    ],
    does: "Trade ships and warships. Coast only",
    group: "district",
  },
  {
    type: UnitType.Factory,
    icon: "factory",
    from: 4,
    names: ["Factory", "Assembly plant", "Industrial complex", "Autofactory"],
    does: "Railways that link nearby cities and ports for gold",
    group: "district",
  },
  {
    type: UnitType.DefensePost,
    icon: "watchtower",
    from: 0,
    names: [
      "Palisade",
      "Fort",
      "Castle",
      "Star fort",
      "Redoubt",
      "Bunker",
      "Hardened bunker",
      "Shield array",
    ],
    does: "Attackers nearby lose far more and move slowly",
    group: "military",
  },
  {
    type: UnitType.SiegeWorkshop,
    icon: "catapult",
    from: 1,
    names: [
      "Catapults",
      "Trebuchets",
      "Bombards",
      "Field guns",
      "Howitzers",
      "Rocket artillery",
      "Railguns",
    ],
    does: "Silences enemy fortifications in range and helps attacks there",
    group: "military",
  },
  {
    type: UnitType.Warship,
    icon: "galleon",
    from: 3,
    names: ["Frigate", "Ironclad", "Destroyer", "Missile cruiser", "Railship"],
    does: "Patrols, sinks boats and captures trade",
    group: "military",
  },
  {
    type: UnitType.Airfield,
    icon: "airplane-departure",
    from: 5,
    names: ["Airfield", "Air base", "Drone base"],
    does: "Launches air strikes",
    group: "military",
  },
  {
    type: UnitType.SAMLauncher,
    icon: "missile-launcher",
    from: 5,
    names: ["Flak battery", "Missile battery", "Laser battery"],
    does: "Shoots down air strikes and missiles",
    group: "military",
  },
  {
    type: UnitType.MissileSilo,
    icon: "missile-pod",
    from: 6,
    names: ["Missile silo"],
    does: "Launches nuclear missiles",
    group: "military",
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
    type: UnitType.Bomber,
    icon: "bomber",
    from: 5,
    names: ["Air strike"],
    does: "Hits a small area. Levels a building down",
    group: "strike",
  },
  {
    type: UnitType.AtomBomb,
    icon: "nuclear-bomb",
    from: 6,
    names: ["Atom bomb"],
    does: "Destroys everything in a wide area",
    group: "strike",
  },
  {
    type: UnitType.HydrogenBomb,
    icon: "mushroom-cloud",
    from: 7,
    names: ["Hydrogen bomb"],
    does: "Erases a region",
    group: "strike",
  },
  {
    type: UnitType.MIRV,
    icon: "missile-swarm",
    from: 7,
    names: ["Guided warheads"],
    does: "Hundreds of warheads across one rival",
    group: "strike",
  },
];

const BY_TYPE = new Map(BUILDINGS.map((b) => [b.type, b]));
export const buildingDef = (type: UnitType): BuildingDef | undefined =>
  BY_TYPE.get(type);

/** A building's name in its owner's age. */
export function buildingName(type: UnitType, age: number): string {
  const def = BY_TYPE.get(type);
  if (def === undefined) return type;
  const i = Math.min(Math.max(0, age - def.from), def.names.length - 1);
  return def.names[i];
}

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
    tech: "satellites",
    cost: 7_000_000,
    seconds: 45,
  },
  {
    name: "Generation ship",
    tech: "starflight",
    cost: 12_000_000,
    seconds: 60,
  },
] as const;
/** After the last stage the ship must stay safe this long. */
export const VOYAGE_COUNTDOWN_SECONDS = 90;
/** Wonders to hold, and for how long, to win by heritage. */
export const HERITAGE_WONDERS = 8;
export const HERITAGE_SECONDS = 180;
