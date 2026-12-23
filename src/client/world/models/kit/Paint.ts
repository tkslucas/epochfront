import { Color } from "three";

export interface Paint {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  /** 0-1: how much the owner's color replaces this one. */
  readonly tint: number;
  /** 0-1: emissive. */
  readonly glow: number;
}

export function paint(hex: string, tint = 0, glow = 0): Paint {
  const c = new Color(hex);
  return { r: c.r, g: c.g, b: c.b, tint, glow };
}

export const tinted = (p: Paint, tint = 0.9): Paint => ({ ...p, tint });
export const lit = (p: Paint, glow = 0.9): Paint => ({ ...p, glow });
export const shade = (p: Paint, k: number): Paint => ({
  ...p,
  r: p.r * k,
  g: p.g * k,
  b: p.b * k,
});
export const mix = (a: Paint, b: Paint, k: number): Paint => ({
  r: a.r + (b.r - a.r) * k,
  g: a.g + (b.g - a.g) * k,
  b: a.b + (b.b - a.b) * k,
  tint: a.tint + (b.tint - a.tint) * k,
  glow: a.glow + (b.glow - a.glow) * k,
});

export const P = {
  owner: paint("#d8c9a8", 0.95),
  ownerSoft: paint("#cdb48a", 0.7),
  ownerDark: paint("#4a3a2c", 0.72),

  dirt: paint("#bd9a66"),
  dirtDark: paint("#9c7a4d"),
  field: paint("#dcb75a"),
  furrow: paint("#b98f45"),
  grass: paint("#86a857"),
  dryGrass: paint("#c2ad66"),
  leaf: paint("#5f8f49"),
  leafDark: paint("#43703f"),
  leafLight: paint("#8db255"),
  cypress: paint("#3f6b46"),
  water: paint("#55b5b4"),
  waterDeep: paint("#3a8f9c"),
  foam: paint("#e4f5ef"),
  sand: paint("#e7d3a1"),
  rock: paint("#968c7f"),
  rockDark: paint("#6f675e"),
  rockLight: paint("#b8ac9a"),
  snow: paint("#f4f1e8"),

  mud: paint("#c4935f"),
  mudLight: paint("#dcb27c"),
  thatch: paint("#d9b15f"),
  thatchDark: paint("#ae8440"),
  timber: paint("#6d482c"),
  timberDark: paint("#4c3221"),
  wood: paint("#a3713f"),
  woodLight: paint("#c69a5f"),
  cloth: paint("#efe3c6"),
  hide: paint("#a87849"),

  marble: paint("#f5eedf"),
  marbleShade: paint("#ddd0b6"),
  limestone: paint("#e6d4a9"),
  limestoneDark: paint("#c9b181"),
  paving: paint("#d8c8a4"),
  pavingDark: paint("#bba884"),
  terracotta: paint("#cf6f43"),
  terracottaDark: paint("#a9522f"),

  stone: paint("#bdb09a"),
  stoneLight: paint("#d3c8b3"),
  stoneDark: paint("#93887a"),
  plaster: paint("#f3e2bf"),
  ochre: paint("#e6b160"),
  rose: paint("#df9d7c"),
  sage: paint("#b8bd8a"),

  brick: paint("#c56a48"),
  brickDark: paint("#a35039"),
  brickLight: paint("#d98c63"),
  slate: paint("#5e6a75"),
  slateDark: paint("#434c56"),
  copper: paint("#6fb39b"),
  copperDark: paint("#4c8a79"),
  iron: paint("#4a4f55"),
  ironDark: paint("#2f3338"),
  rust: paint("#a65a36"),

  concrete: paint("#d3ccbd"),
  concreteDark: paint("#a69f92"),
  asphalt: paint("#959086"),
  asphaltDark: paint("#827f79"),
  deco: paint("#e8d3a6"),
  decoDark: paint("#c79f68"),
  steel: paint("#aeb7bb"),
  steelDark: paint("#77828a"),
  glass: paint("#79bccd"),
  glassDark: paint("#4d8ba6"),
  glassPale: paint("#b7dfe2"),
  olive: paint("#7f8450"),
  oliveDark: paint("#5b6039"),

  shell: paint("#f6f3ec"),
  shellShade: paint("#d5d8dc"),
  carbon: paint("#3c4350"),

  gold: paint("#e8b647"),
  goldDark: paint("#b98330"),
  bronze: paint("#c9953f"),
  white: paint("#faf6ec"),
  red: paint("#c9432f"),
  black: paint("#2a2826"),
  window: paint("#4b4a4c"),
  windowBlue: paint("#5b8fa3"),
  door: paint("#5a3a24"),

  lamp: paint("#ffc65c", 0, 0.75),
  fire: paint("#ff9a3c", 0, 1),
  ember: paint("#ff5a24", 0, 0.9),
  lava: paint("#ff6420", 0, 1),
  neon: paint("#4fdcd2", 0, 0.7),
  violet: paint("#a184f7", 0, 0.7),
  radium: paint("#93d92f", 0, 0.6),
} as const;
