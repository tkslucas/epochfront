/** The seven ages, in order. A player's age is an index into this list. */
export const AGES = [
  {
    id: "ancient",
    name: "Ancient Age",
    icon: "stone-wheel",
  },
  {
    id: "classical",
    name: "Classical Age",
    icon: "greek-temple",
  },
  {
    id: "medieval",
    name: "Medieval Age",
    icon: "castle",
  },
  {
    id: "renaissance",
    name: "Renaissance",
    icon: "astrolabe",
  },
  {
    id: "industrial",
    name: "Industrial Age",
    icon: "steam-locomotive",
  },
  {
    id: "modern",
    name: "Modern Age",
    icon: "biplane",
  },
  {
    id: "space",
    name: "Space Age",
    icon: "ringed-planet",
  },
] as const;

export type AgeId = (typeof AGES)[number]["id"];
export const LAST_AGE = AGES.length - 1;

/** Technologies of an age needed to leave it. */
export const TECHS_TO_ADVANCE = 2;
