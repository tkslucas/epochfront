/** The eight ages, in order. A player's age is an index into this list. */
export const AGES = [
  {
    id: "ancient",
    name: "Ancient Age",
    icon: "stone-wheel",
    accent: "#d08a55",
    line: "Fire, bronze and the first walls.",
  },
  {
    id: "classical",
    name: "Classical Age",
    icon: "greek-temple",
    accent: "#e0c890",
    line: "Roads, coins and questions without answers.",
  },
  {
    id: "medieval",
    name: "Medieval Age",
    icon: "castle",
    accent: "#c25450",
    line: "Oaths are sworn, and castles rise to keep them.",
  },
  {
    id: "renaissance",
    name: "Renaissance",
    icon: "astrolabe",
    accent: "#6fae84",
    line: "The edges of the map begin to move.",
  },
  {
    id: "industrial",
    name: "Industrial Age",
    icon: "steam-locomotive",
    accent: "#c98f3f",
    line: "Coal in, smoke out, and the world gets smaller.",
  },
  {
    id: "modern",
    name: "Modern Age",
    icon: "biplane",
    accent: "#6aa3c9",
    line: "Every front now has a sky above it.",
  },
  {
    id: "atomic",
    name: "Atomic Age",
    icon: "atom",
    accent: "#a9d14b",
    line: "The last weapon is also the last warning.",
  },
  {
    id: "space",
    name: "Space Age",
    icon: "ringed-planet",
    accent: "#a68cf0",
    line: "One world was never going to be enough.",
  },
] as const;

export type AgeId = (typeof AGES)[number]["id"];
export const LAST_AGE = AGES.length - 1;

/** Technologies of an age needed to leave it. */
export const TECHS_TO_ADVANCE = 2;
