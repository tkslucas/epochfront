/** As JoinUsernameSchema has it: what the map can draw. */
const DRAWABLE = /[^ _.\-a-zA-Z0-9\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF]/g;
export const NAME_MIN = 3;
export const NAME_MAX = 20;

export const cleanName = (raw: string): string =>
  raw.replace(DRAWABLE, "").slice(0, NAME_MAX);

export const isName = (name: string): boolean =>
  name.trim().length >= NAME_MIN && /[a-zA-Z0-9\u00C0-\u00FF]/.test(name);

const FIRST = [
  "Amber",
  "Iron",
  "Salt",
  "Copper",
  "River",
  "Winter",
  "Cedar",
  "Ember",
  "Olive",
  "Quiet",
  "Silver",
  "Storm",
  "Saffron",
  "Marble",
  "Indigo",
  "Ochre",
];
const LAST = [
  "Heron",
  "Fox",
  "Ibis",
  "Lynx",
  "Falcon",
  "Otter",
  "Stag",
  "Crane",
  "Jackal",
  "Raven",
  "Ibex",
  "Marten",
  "Condor",
  "Jaguar",
  "Boar",
  "Swift",
];
const pick = (list: readonly string[]) =>
  list[Math.floor(Math.random() * list.length)];

export const suggestName = (): string => `${pick(FIRST)} ${pick(LAST)}`;
