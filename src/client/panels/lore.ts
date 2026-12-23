import type { LandmarkId } from "@openfront/engine-api/epoch/Landmarks";
import type { WonderId } from "@openfront/engine-api/epoch/Wonders";

/** What was said, and who said it. */
export type Quote = readonly [text: string, by: string];

/** A line for each wonder's card, about it or about what it stands for. */
export const LORE: Record<WonderId | LandmarkId, Quote> = {
  stonehenge: ["Stonehenge is not, but what the devil is it?", "Lord Byron"],
  great_pyramid: [
    "From the summit of these pyramids, forty centuries look down upon you.",
    "Napoleon Bonaparte",
  ],
  great_library: [
    "A healing place of the soul.",
    "Over the door of an Egyptian library",
  ],
  colossus: ["Even lying on the ground, it is a marvel.", "Pliny the Elder"],
  colosseum: ["While stands the Coliseum, Rome shall stand.", "Lord Byron"],
  great_wall: [
    "Who has not reached the Great Wall is no hero.",
    "Chinese saying",
  ],
  angkor_wat: [
    "Grander than anything left to us by Greece or Rome.",
    "Henri Mouhot",
  ],
  machu_picchu: ["It fairly took my breath away.", "Hiram Bingham"],
  forbidden_city: [
    "Like the north star, which keeps its place while all the stars turn towards it.",
    "Confucius, on good rule",
  ],
  taj_mahal: [
    "One teardrop on the cheek of time.",
    "After Rabindranath Tagore",
  ],
  himeji_castle: [
    "People are the castle, people are the stone walls, people are the moat.",
    "Attributed to Takeda Shingen",
  ],
  saint_basils: [
    "It is the most original building in the world; it recalls nothing that you have ever seen.",
    "Théophile Gautier",
  ],
  big_ben: ["All through this hour, Lord, be my guide.", "Words to the chimes"],
  eiffel_tower: [
    "I ought to be jealous of the tower. She is more famous than I am.",
    "Attributed to Gustave Eiffel",
  ],
  cristo_redentor: ["Arms open over Guanabara.", "Tom Jobim"],
  golden_gate: ["At last the mighty task is done.", "Joseph Strauss"],
  sydney_opera: [
    "A building that changed the image of an entire country.",
    "Frank Gehry",
  ],
  manhattan_project: [
    "Now I am become Death, the destroyer of worlds.",
    "J. Robert Oppenheimer",
  ],
  apollo_program: [
    "That's one small step for a man, one giant leap for mankind.",
    "Neil Armstrong",
  ],
  space_elevator: [
    "It will be built about 50 years after everyone stops laughing.",
    "Arthur C. Clarke",
  ],

  volcano: [
    "The cloud was rising, in shape most like a pine tree.",
    "Pliny the Younger, on Vesuvius",
  ],
  elder_tree: [
    "The tree which moves some to tears of joy is to others only a green thing in the way.",
    "After William Blake",
  ],
  geysers: [
    "As if this earth in fast thick pants were breathing.",
    "Samuel Taylor Coleridge",
  ],
  crater: [
    "The heavens themselves blaze forth the death of princes.",
    "William Shakespeare",
  ],
  crystals: [
    "It will flame out, like shining from shook foil.",
    "Gerard Manley Hopkins",
  ],
  painted_canyon: [
    "The ages have been at work on it, and man can only mar it.",
    "Theodore Roosevelt",
  ],
  great_reef: [
    "Of his bones are coral made; those are pearls that were his eyes.",
    "William Shakespeare",
  ],
  thunder_falls: [
    "The sounding cataract haunted me like a passion.",
    "William Wordsworth",
  ],
};
