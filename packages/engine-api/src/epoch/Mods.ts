/**
 * Every bonus in the game is a sum of these. Positive is always good for the
 * owner; fractions are additive (two +0.1 make +0.2).
 */
export const MOD_KEYS = [
  "attack", // own losses when attacking ÷ (1 + x)
  "attackSpeed", // conquest speed × (1 + x)
  "defense", // attackers' losses against us × (1 + x)
  "expand", // wilderness: speed × (1 + x), losses ÷ (1 + x)
  "siege", // reach and power of siege workshops
  "troopCap",
  "troopGrowth",
  "cityTroops", // troops each city level adds × (1 + x)
  "gold", // worker and market income
  "goldFlat", // gold per second
  "trade",
  "train",
  "science",
  "scienceFlat", // per second
  "culture",
  "cultureFlat", // per second
  "adjacency", // district adjacency × (1 + x)
  "buildCost", // cost × (1 - x)
  "buildSpeed", // build time ÷ (1 + x)
  "wonderCost",
  "wonderSpeed",
  "boatSpeed", // 0.4 and up doubles the pace of boats
  "boatCount", // extra boats at sea
  "naval", // warship health and damage
  "strikeCost", // bombers and missiles: cost × (1 - x)
  "strikeResist", // troops lost to strikes × (1 - x)
  "postRange", // tiles
  "vision", // tiles; ALL_VISION and up shows the whole world
  "golden", // golden age length × (1 + x)
  "eureka", // extra share of a tech's cost a eureka pays
] as const;

export type ModKey = (typeof MOD_KEYS)[number];
export type Mods = Partial<Record<ModKey, number>>;

export const ALL_VISION = 5000;

/** Adds `from` to `into`, times `scale`. */
export function addMods(into: Mods, from: Mods, scale = 1): void {
  for (const key in from) {
    const k = key as ModKey;
    into[k] = (into[k] ?? 0) + from[k]! * scale;
  }
}

const PERCENT_LABELS: Partial<Record<ModKey, string>> = {
  attack: "attack strength",
  attackSpeed: "attack speed",
  defense: "defense",
  expand: "expansion into wilderness",
  siege: "siege power",
  troopCap: "maximum troops",
  troopGrowth: "troop growth",
  cityTroops: "troops from cities",
  gold: "gold",
  trade: "trade ship gold",
  train: "train gold",
  science: "science",
  culture: "culture",
  adjacency: "district adjacency",
  buildSpeed: "building speed",
  wonderSpeed: "wonder building speed",
  naval: "warship strength",
  golden: "golden age length",
};

function percent(x: number): string {
  const v = Math.round(x * 100);
  return `${v > 0 ? "+" : ""}${v}%`;
}

/** One line per bonus, for tooltips and cards. */
export function describeMods(mods: Mods): string[] {
  const out: string[] = [];
  for (const k of MOD_KEYS) {
    const x = mods[k];
    if (x === undefined || x === 0) continue;
    const label = PERCENT_LABELS[k];
    if (label !== undefined) {
      out.push(`${percent(x)} ${label}`);
      continue;
    }
    switch (k) {
      case "goldFlat":
        out.push(`+${Math.round(x)} gold per second`);
        break;
      case "scienceFlat":
        out.push(`+${x} science per second`);
        break;
      case "cultureFlat":
        out.push(`+${x} culture per second`);
        break;
      case "buildCost":
        out.push(`Buildings cost ${percent(-x)}`);
        break;
      case "wonderCost":
        out.push(`Wonders cost ${percent(-x)}`);
        break;
      case "strikeCost":
        out.push(`Air strikes and missiles cost ${percent(-x)}`);
        break;
      case "strikeResist":
        out.push(`${percent(-x)} troops lost to strikes`);
        break;
      case "boatSpeed":
        out.push("Boats sail twice as fast");
        break;
      case "boatCount":
        out.push(`+${x} ${x === 1 ? "boat" : "boats"} at sea`);
        break;
      case "postRange":
        out.push(`+${x} fortification range`);
        break;
      case "vision":
        out.push(
          x >= ALL_VISION ? "Reveals the whole world" : `+${x} sight range`,
        );
        break;
      case "eureka":
        out.push(`Eurekas pay ${percent(x)} more of a technology`);
        break;
    }
  }
  return out;
}
