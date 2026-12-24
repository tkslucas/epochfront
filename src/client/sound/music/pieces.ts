/** Who made a recording, and on what terms it is here. */
export interface Source {
  by: string;
  license: keyof typeof LICENSES;
}

export interface Piece extends Source {
  title: string;
  /** Where it comes from. */
  page: string;
  url: string;
}

export const LICENSES = {
  Attribution: "https://commons.wikimedia.org/wiki/Template:Attribution",
  "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY-SA 2.0": "https://creativecommons.org/licenses/by-sa/2.0/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "Public domain": "https://creativecommons.org/publicdomain/mark/1.0/",
} as const;

const FILES = import.meta.glob<string>("/resources/music/*.m4a", {
  eager: true,
  query: "?url",
  import: "default",
});

const LAHAV: Source = {
  by: "Omri Lahav and others for 0 A.D. by Wildfire Games",
  license: "CC BY-SA 3.0",
};
const ADVENT: Source = {
  by: "Advent Chamber Orchestra",
  license: "CC BY-SA 2.0",
};
const MARINES: Source = {
  by: "United States Marine Band",
  license: "Public domain",
};
const SKIDMORE: Source = {
  by: "Skidmore College Orchestra, Musopen",
  license: "Attribution",
};
const MUSOPEN: Source = { by: "Musopen", license: "Public domain" };
const ZHELANOV: Source = { by: "Alexandr Zhelanov", license: "CC BY 4.0" };
const PABLO: Source = { by: "Matthew Pablo", license: "CC BY 3.0" };
const MACLEOD: Source = {
  by: "Kevin MacLeod (incompetech.com)",
  license: "CC BY 4.0",
};

const ZERO_AD =
  "https://github.com/0ad/0ad/tree/master/binaries/data/mods/public/audio/music";
const COMMONS = "https://commons.wikimedia.org/wiki/File:";
const GAME_ART = "https://opengameart.org/content/";

const piece = (
  file: string,
  title: string,
  source: Source,
  page: string,
): Piece => ({
  title,
  page,
  url: FILES[`/resources/music/${file}.m4a`],
  ...source,
});

/** By age. The first piece of each is what the age opens with. */
const AGES: readonly (readonly Piece[])[] = [
  [
    piece("honor-bound", "Honor Bound", LAHAV, ZERO_AD),
    piece(
      "in-the-shadow-of-olympus",
      "In the Shadow of Olympus",
      LAHAV,
      ZERO_AD,
    ),
    piece("rise-of-macedon", "Rise of Macedon", LAHAV, ZERO_AD),
  ],
  [
    piece("celtica", "Celtica", LAHAV, ZERO_AD),
    piece("highland-mist", "Highland Mist", LAHAV, ZERO_AD),
    piece("tale-of-warriors", "Tale of Warriors", LAHAV, ZERO_AD),
  ],
  [
    piece(
      "queen-of-sheba",
      "Handel: Arrival of the Queen of Sheba",
      ADVENT,
      `${COMMONS}Handel_-_Arrival_of_the_Queen_of_Sheba.ogg`,
    ),
    piece(
      "il-conte-orlando",
      "Molinaro and Respighi: Il conte Orlando",
      MARINES,
      `${COMMONS}Balletto_detto_Il_conte_Orlando.ogg`,
    ),
    piece(
      "alla-hornpipe",
      "Handel: Alla hornpipe",
      MARINES,
      `${COMMONS}Handel%27s_Water_Music_-_12._Alla_hornpipe_-_Chamber_Orchestra_-_United_States_Marine_Band.opus`,
    ),
  ],
  [
    piece(
      "new-world",
      "Dvořák: From the New World, finale",
      MUSOPEN,
      `${COMMONS}Antonin_Dvorak_-_symphony_no._9_in_e_minor_%27from_the_new_world%27,_op._95_-_iv._allegro_con_fuoco.ogg`,
    ),
    piece(
      "great-gate-of-kiev",
      "Mussorgsky and Ravel: The Great Gate of Kiev",
      MUSOPEN,
      `${COMMONS}Modest_Mussorgsky_-_pictures_at_an_exhibition_-_x._la_grande_porte_de_kiev_-_allegro_alla_breve._maestoso._con_grandezza.ogg`,
    ),
  ],
  [
    piece(
      "jupiter",
      "Holst: Jupiter",
      SKIDMORE,
      `${COMMONS}Gustav_Holst_-_the_planets,_op._32_-_iv._jupiter,_the_bringer_of_jollity.ogg`,
    ),
    piece(
      "initiate-landing",
      "Initiate Landing",
      ZHELANOV,
      `${GAME_ART}initiate-landing`,
    ),
    piece("proxima", "Proxima", ZHELANOV, `${GAME_ART}proxima`),
  ],
];

const WAR_OF_BLADES: readonly Piece[] = [
  piece(
    "crusade",
    "Crusade",
    MACLEOD,
    "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100884",
  ),
  piece("only-300-stood", "Only 300 Stood", LAHAV, ZERO_AD),
  piece("taiko", "Taiko", LAHAV, ZERO_AD),
];
const WAR_OF_GUNS: readonly Piece[] = [
  piece(
    "mars",
    "Holst: Mars",
    SKIDMORE,
    `${COMMONS}Gustav_Holst_-_the_planets,_op._32_-_i._mars,_the_bringer_of_war.ogg`,
  ),
  piece(
    "tropic-strike",
    "Tropic Strike",
    PABLO,
    `${GAME_ART}tropic-strike-live-orchestra`,
  ),
];
const MODERN = 3;

export const PIECES: readonly Piece[] = [
  ...AGES.flat(),
  ...WAR_OF_BLADES,
  ...WAR_OF_GUNS,
];

export function playlistFor(age: number, war: boolean): readonly Piece[] {
  if (war) return age < MODERN ? WAR_OF_BLADES : WAR_OF_GUNS;
  return AGES[Math.max(0, Math.min(AGES.length - 1, age))];
}
