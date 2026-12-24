import { Color } from "three";

/** What a surface is made of; the shader draws it in rows, courses or boards. */
export const enum Grain {
  Plain,
  /** Rows of roof tiles, each row overlapping the one below. */
  Tiles,
  Thatch,
  /** Boards laid across. */
  Boards,
  /** Boards or staves standing up. */
  Planks,
  /** Dressed stone. */
  Blocks,
  Bricks,
  /** Paving stones. */
  Flags,
  /** Standing seams of sheet metal or folds of cloth. */
  Seams,
  Turf,
  /** Pools and basins: the reflection moves. */
  Water,
  /** The land a model stands on: drawn plain, in the colors of wherever that is. */
  Land,
  /** A wall with rows of windows, fitted to each side. */
  Windows,
  BrickWindows,
  /** A wall of glass in a grid of bars, fitted to each side. */
  Panes,
}

/** How long and high a cell of each grain is, in units. */
export const CELLS: readonly (readonly [number, number])[] = [
  [1, 1],
  [0.22, 0.2],
  [0.055, 0.32],
  [1.3, 0.15],
  [0.16, 3],
  [0.5, 0.25],
  [0.3, 0.13],
  [0.46, 0.36],
  [0.18, 40],
  [0.07, 0.22],
  [1, 1],
  [1, 1],
  [0.4, 0.46],
  [0.4, 0.46],
  [0.3, 0.32],
];

/** Whether cells are stretched so that whole ones cover a side. */
export const fitted = (g: Grain): boolean => g >= Grain.Windows;

export interface Paint {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  /** 0-1: how much the owner's color replaces this one. */
  readonly tint: number;
  /** 0-1: emissive. Up to 0.5 it is lit after dark only, above that it burns by day as well. */
  readonly glow: number;
  /** Up to 1 for glass and water, down to -1 for metal; 0 is matte. */
  readonly gloss?: number;
  readonly grain?: Grain;
  /** Another cell size than the grain's own: [across, up]. */
  readonly cell?: readonly [number, number];
}

export function paint(
  hex: string,
  tint = 0,
  glow = 0,
  gloss = 0,
  grain = Grain.Plain,
): Paint {
  const c = new Color(hex);
  return { r: c.r, g: c.g, b: c.b, tint, glow, gloss, grain };
}

const made = (hex: string, grain: Grain, gloss = 0): Paint =>
  paint(hex, 0, 0, gloss, grain);
const clear = (hex: string, gloss: number, grain = Grain.Plain): Paint =>
  paint(hex, 0, 0, gloss, grain);
const metal = (hex: string, gloss: number, grain = Grain.Plain): Paint =>
  paint(hex, 0, 0, -gloss, grain);

/** The same color in another material. */
export const grained = (p: Paint, grain: Grain): Paint => ({ ...p, grain });
/** The same wall with rows of windows; `across` and `up` are the space each one takes. */
export const windowed = (p: Paint, across = 0.4, up = 0.46): Paint => ({
  ...p,
  grain: p.grain === Grain.Bricks ? Grain.BrickWindows : Grain.Windows,
  cell: [across, up],
});
export const plain = (p: Paint): Paint => ({ ...p, grain: Grain.Plain });
export const asLand = (p: Paint): Paint => ({ ...p, grain: Grain.Land });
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
  gloss: (a.gloss ?? 0) + ((b.gloss ?? 0) - (a.gloss ?? 0)) * k,
  grain: k < 0.5 ? a.grain : b.grain,
  cell: k < 0.5 ? a.cell : b.cell,
});

export const P = {
  /** Cloth, painted wood and metal in the owner's color. */
  owner: paint("#d8c9a8", 0.95),
  /** Roofs in the owner's color, by what they are made of. */
  ownerTiles: paint("#d8c9a8", 0.93, 0, 0, Grain.Tiles),
  ownerThatch: paint("#d8b878", 0.8, 0, 0, Grain.Thatch),
  ownerBoards: paint("#d8c9a8", 0.9, 0, 0, Grain.Boards),
  ownerSeams: paint("#d8c9a8", 0.93, 0, -0.2, Grain.Seams),
  ownerSoft: paint("#cdb48a", 0.7),
  ownerDark: paint("#4a3a2c", 0.72),

  dirt: paint("#bd9a66"),
  dirtDark: paint("#9c7a4d"),
  field: made("#dcb75a", Grain.Thatch),
  grass: made("#86a857", Grain.Turf),
  dryGrass: made("#c2ad66", Grain.Turf),
  leaf: paint("#5f8f49"),
  leafDark: paint("#43703f"),
  leafLight: paint("#8db255"),
  cypress: paint("#3f6b46"),
  water: clear("#4fb3b6", 0.7, Grain.Water),
  waterDeep: clear("#348a9a", 0.75, Grain.Water),
  foam: paint("#e4f5ef"),
  sand: paint("#e7d3a1"),
  rock: paint("#968c7f"),
  rockDark: paint("#6f675e"),
  rockLight: paint("#b8ac9a"),

  mud: paint("#c4935f"),
  mudLight: paint("#dcb27c"),
  thatch: made("#d9b15f", Grain.Thatch),
  thatchDark: made("#ae8440", Grain.Thatch),
  timber: paint("#6d482c"),
  timberDark: paint("#4c3221"),
  wood: made("#a3713f", Grain.Boards),
  woodLight: made("#c69a5f", Grain.Boards),
  cloth: paint("#efe3c6"),
  hide: paint("#a87849"),

  marble: clear("#f5eedf", 0.1),
  marbleShade: paint("#ddd0b6"),
  limestone: made("#e6d4a9", Grain.Blocks),
  limestoneDark: made("#c9b181", Grain.Blocks),
  paving: made("#d8c8a4", Grain.Flags),
  pavingDark: made("#bba884", Grain.Flags),
  terracotta: made("#cf6f43", Grain.Tiles),
  terracottaDark: made("#a9522f", Grain.Tiles),

  stone: made("#bdb09a", Grain.Blocks),
  stoneLight: made("#d3c8b3", Grain.Blocks),
  stoneDark: made("#93887a", Grain.Blocks),
  plaster: paint("#f3e2bf"),
  ochre: paint("#e6b160"),
  rose: paint("#df9d7c"),
  sage: paint("#b8bd8a"),

  brick: made("#c56a48", Grain.Bricks),
  brickDark: made("#a35039", Grain.Bricks),
  brickLight: made("#d98c63", Grain.Bricks),
  slate: clear("#5e6a75", 0.12, Grain.Tiles),
  slateDark: clear("#434c56", 0.12, Grain.Tiles),
  copper: metal("#6fb39b", 0.3, Grain.Seams),
  copperDark: metal("#4c8a79", 0.3, Grain.Seams),
  iron: metal("#4a4f55", 0.35),
  ironDark: metal("#2f3338", 0.3),
  rust: paint("#a65a36"),

  concrete: paint("#d3ccbd"),
  concreteDark: paint("#a69f92"),
  asphalt: paint("#959086"),
  asphaltDark: paint("#827f79"),
  deco: paint("#e8d3a6"),
  decoDark: paint("#c79f68"),
  steel: metal("#aeb7bb", 0.55),
  steelDark: metal("#77828a", 0.5),
  glass: clear("#6fb2c6", 0.9, Grain.Panes),
  glassDark: clear("#417d9a", 0.95, Grain.Panes),
  glassPale: clear("#b7dfe2", 0.8, Grain.Panes),
  olive: paint("#7f8450"),
  oliveDark: paint("#5b6039"),

  shell: clear("#f6f3ec", 0.2),
  shellShade: clear("#d5d8dc", 0.2),
  carbon: clear("#3c4350", 0.4),

  gold: metal("#e8b647", 0.9),
  goldDark: metal("#b98330", 0.8),
  bronze: metal("#c9953f", 0.75),
  white: paint("#faf6ec"),
  red: paint("#c9432f"),
  black: paint("#2a2826"),
  window: clear("#434549", 0.55),
  windowBlue: clear("#5b8fa3", 0.7),
  door: paint("#5a3a24"),

  lamp: paint("#ffc65c", 0, 0.5),
  /** A window with a light on behind it. */
  lampPane: paint("#94784c", 0, 0.5),
  /** The glass of a cabin or a control room, lit after dark. */
  cabin: paint("#8ea9a4", 0, 0.42),
  /** A slit or a deep doorway: dark by day, a light far inside by night. */
  inside: paint("#4b3a28", 0, 0.5),
  fire: paint("#ff9a3c", 0, 1),
  ember: paint("#ff5a24", 0, 0.9),
  lava: paint("#ff6420", 0, 1),
  neon: paint("#4fdcd2", 0, 0.7),
  radium: paint("#93d92f", 0, 0.6),
} as const;
