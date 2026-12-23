/** The eight ages, in order. A player's age is an index into this list. */
export const AGES = [
  {
    id: "ancient",
    name: "Ancient Age",
    icon: "stone-wheel",
    accent: "#d08a55",
  },
  {
    id: "classical",
    name: "Classical Age",
    icon: "greek-temple",
    accent: "#e0c890",
  },
  {
    id: "medieval",
    name: "Medieval Age",
    icon: "castle",
    accent: "#c25450",
  },
  {
    id: "renaissance",
    name: "Renaissance",
    icon: "astrolabe",
    accent: "#6fae84",
  },
  {
    id: "industrial",
    name: "Industrial Age",
    icon: "steam-locomotive",
    accent: "#c98f3f",
  },
  {
    id: "modern",
    name: "Modern Age",
    icon: "biplane",
    accent: "#6aa3c9",
  },
  {
    id: "atomic",
    name: "Atomic Age",
    icon: "atom",
    accent: "#a9d14b",
  },
  {
    id: "space",
    name: "Space Age",
    icon: "ringed-planet",
    accent: "#a68cf0",
  },
] as const;

export type AgeId = (typeof AGES)[number]["id"];
export const LAST_AGE = AGES.length - 1;

/** Technologies of an age needed to leave it. */
export const TECHS_TO_ADVANCE = 2;
