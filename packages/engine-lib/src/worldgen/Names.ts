import { PseudoRandom } from "../PseudoRandom";

// Two plain words run together: places anyone could have named.
const ANYWHERE = [
  "Amber",
  "Ash",
  "Bell",
  "Bramble",
  "Bright",
  "Candle",
  "Clover",
  "Copper",
  "Dusk",
  "Ember",
  "Fallow",
  "Far",
  "Fern",
  "Glass",
  "Half",
  "Honey",
  "Lantern",
  "Lark",
  "Long",
  "Loom",
  "Moon",
  "Moth",
  "Nettle",
  "Owl",
  "Plum",
  "Quill",
  "Quiet",
  "Red",
  "Rook",
  "Sparrow",
  "Sun",
  "Thistle",
  "Timber",
  "Wander",
  "Willow",
  "Wren",
];
const BY_THE_SEA = [
  "Brine",
  "Drift",
  "Foam",
  "Gull",
  "Heron",
  "Kelp",
  "Net",
  "Pearl",
  "Salt",
  "Shell",
  "Tide",
  "Whistle",
];
const IN_THE_HILLS = [
  "Crag",
  "Eagle",
  "Flint",
  "Frost",
  "Goat",
  "Heather",
  "High",
  "Iron",
  "Pine",
  "Slate",
  "Stone",
  "Wind",
];
const ENDINGS = [
  "bank",
  "barrow",
  "bend",
  "brook",
  "cross",
  "croft",
  "end",
  "fall",
  "field",
  "fold",
  "ford",
  "garth",
  "gate",
  "grove",
  "haven",
  "hearth",
  "hollow",
  "keep",
  "landing",
  "light",
  "march",
  "meadow",
  "mere",
  "mill",
  "moor",
  "post",
  "reach",
  "rest",
  "ridge",
  "row",
  "stead",
  "step",
  "wake",
  "watch",
  "water",
  "well",
];
const COUNTED = [
  "Barrels",
  "Chimneys",
  "Doors",
  "Fires",
  "Lanterns",
  "Orchards",
  "Sisters",
  "Stones",
  "Wells",
  "Willows",
];
const COUNTS = ["Two", "Three", "Five", "Seven", "Nine"];

/** Draws village names, never the same one twice. */
export class VillageNames {
  private readonly used = new Set<string>();

  constructor(private readonly rng: PseudoRandom) {}

  next(place: "plains" | "hills" | "shore"): string {
    for (let tries = 0; tries < 200; tries++) {
      const name = this.draw(place);
      if (this.used.has(name)) continue;
      this.used.add(name);
      return name;
    }
    const name = `${this.draw(place)} ${this.used.size}`;
    this.used.add(name);
    return name;
  }

  private draw(place: "plains" | "hills" | "shore"): string {
    const { rng } = this;
    if (rng.chance(12)) {
      return `${rng.randElement(COUNTS)} ${rng.randElement(COUNTED)}`;
    }
    const local =
      place === "shore"
        ? BY_THE_SEA
        : place === "hills"
          ? IN_THE_HILLS
          : ANYWHERE;
    const first = rng.randElement(rng.chance(3) ? ANYWHERE : local);
    const last = rng.randElement(ENDINGS);
    const head = first.toLowerCase();
    // "Stonestone" and "Loommill" don't read well.
    if (head === last || head[head.length - 1] === last[0]) {
      return this.draw(place);
    }
    return first + last;
  }
}
