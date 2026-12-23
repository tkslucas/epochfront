/**
 * The written music. One theme, eight settings: its head (1-2-5) and its two
 * falling thirds (4-3-2, 7-6-5) stay put while meter, mode and harmony change.
 */
export interface Section {
  melody: string;
  bass: string;
  harmony: string;
  /** Inner parts written out where the counterpoint matters. */
  alto?: string;
  tenor?: string;
  counter?: string;
  /** Hand voicings, one per chord, where the style has its own grips. */
  grips?: string;
}

export interface AgeScore {
  id: string;
  mode: string;
  /** Pitch class of the final. */
  tonic: number;
  /** Pitch classes ornaments may use. */
  scale: number[];
  beatsPerBar: number;
  /** Seconds per beat; the beat is an eighth in ages 1 and 2. */
  beat: number;
  swing?: boolean;
  theme: Section;
  second: Section;
  interludes: { bass: string; harmony: string; grips?: string }[];
}

const D = 2;
const F = 5;
const G = 7;
const A = 9;
const C = 0;
const mode = (tonic: number, steps: number[]) =>
  steps.map((s) => (tonic + s) % 12);
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

const ancient: AgeScore = {
  id: "ancient",
  mode: "D pentatonic, no third",
  tonic: D,
  scale: mode(D, [0, 2, 5, 7, 10]),
  beatsPerBar: 4,
  beat: 60 / 58,
  // The gapped scale has no 3rd or 6th, so the theme arrives half-remembered.
  theme: {
    melody:
      "D4:1.5 E4:.5 A4:2 | G4:1.5 D4:.5 E4:2 | E4:1.5 G4:.5 A4:1 D4:1 | E4:3 r:1 |" +
      "D4:1.5 E4:.5 A4:2 | C5:1.5 D5:.5 A4:2 | G4:1.5 E4:.5 D4:1 C4:1 | D4:3 r:1",
    bass: "D3:4 | G2:2 C3:2 | A2:4 | A2:4 | D3:4 | A2:4 | C3:2 G2:2 | D3:4",
    harmony: "D5 | G5:2 C5:2 | A5 | A5 | D5 | A5 | C5:2 G5:2 | D5",
  },
  second: {
    melody:
      "A4:1.5 C5:.5 D5:2 | -:1 r:3 | r:2 D5:.5 C5:.5 A4:1 | G4:1.5 A4:.5 E4:2 |" +
      "r:4 | G4:1.5 E4:.5 D4:1 C4:1 | D4:1.5 E4:.5 G4:2 | A4:3 r:1",
    bass: "D3:4 | D3:4 | A2:4 | C3:4 | D3:4 | C3:4 | G2:2 C3:2 | A2:4",
    harmony: "D5 | D5 | A5 | C5 | D5 | C5 | G5:2 C5:2 | A5",
  },
  interludes: [
    { bass: "D3:4 | G2:4 | A2:4 | D3:4", harmony: "D5 | G5 | A5 | D5" },
    { bass: "D3:4 | C3:4 | G2:4 | D3:4", harmony: "D5 | C5 | G5 | D5" },
  ],
};

// 5/8, the cretic foot (long-short-long) of the Delphic hymns.
const classical: AgeScore = {
  id: "classical",
  mode: "G Dorian",
  tonic: G,
  scale: mode(G, DORIAN),
  beatsPerBar: 5,
  beat: 60 / 132,
  theme: {
    melody:
      "G4:2 A4:1 D5:2 | C5:2 Bb4:1 A4:2 | Bb4:2 C5:1 D5:1 G4:1 | A4:4 r:1 |" +
      "G4:2 A4:1 D5:2 | F5:2 E5:1 D5:2 | C5:2 Bb4:1 A4:1 F4:1 | G4:4 r:1",
    bass: "G2:5 | A2:5 | G2:5 | D3:5 | G2:5 | A2:5 | C3:3 D3:2 | G2:5",
    harmony: "Gm | F/A | Gm | Dm | Gm | Dm/A | C:3 Dm:2 | Gm",
  },
  second: {
    melody:
      "D5:2 C5:1 D5:2 | E5:2 F5:1 E5:2 | C5:2 A4:1 C5:2 | D5:4 r:1 |" +
      "Bb4:2 A4:1 G4:2 | A4:2 Bb4:1 C5:2 | A4:2 F4:1 A4:2 | G4:4 r:1",
    bass: "G2:5 | C3:5 | A2:5 | D3:5 | G2:3 Bb2:2 | A2:5 | F2:5 | G2:5",
    harmony: "Gm | C | F/A | Dm | Gm | F/A | F | Gm",
  },
  interludes: [
    {
      bass: "G2:5 | G2:5 | A2:5 | Bb2:5 | A2:5 | G2:5",
      harmony: "Gm | C/G | F/A | Bb | Dm/A | Gm",
    },
    {
      bass: "D3:5 | C3:5 | Bb2:5 | A2:5 | F2:5 | G2:5",
      harmony: "Dm | F/C | Gm/Bb | F/A | F | Gm",
    },
  ],
};

// First rhythmic mode, and Machaut's double leading-note cadence into A.
const medieval: AgeScore = {
  id: "medieval",
  mode: "A Dorian",
  tonic: A,
  scale: mode(A, DORIAN),
  beatsPerBar: 6,
  beat: 60 / 150,
  theme: {
    melody:
      "A4:2 B4:1 E5:3 | D5:2 C5:1 B4:3 | C5:2 D5:1 E5:2 A4:1 | B4:5 r:1 |" +
      "A4:2 B4:1 E5:3 | G5:2 F#5:1 E5:3 | D5:2 C5:1 B4:1 G#4:1 F#4:1 | A4:5 r:1",
    bass: "A2:6 | B2:6 | A2:6 | E3:6 | A2:6 | E3:3 C3:3 | D3:3 B2:3 | A2:6",
    harmony: "Am | G/B | Am | Em | Am | Em:3 C:3 | D:3 E/B:3 | A5",
    grips:
      "A2+E3+C4 | B2+D3+G3 | A2+E3+C4 | E3+G3+B3 | A2+E3+C4 | E3+G3+B3:3 C3+G3+C4:3 |" +
      "D3+F#3+A3:3 B2+D#3+G#3:3 | A2+E3+A3",
  },
  second: {
    melody:
      "E5:2 D5:1 E5:2 F#5:1 | G5:2 F#5:1 E5:3 | D5:2 C5:1 D5:2 E5:1 | B4:5 r:1 |" +
      "C5:2 D5:1 E5:2 C5:1 | D5:2 B4:1 G4:3 | A4:2 B4:1 C5:1 B4:1 G4:1 | A4:5 r:1",
    bass: "A2:6 | G2:6 | D3:6 | G2:6 | C3:6 | B2:6 | A2:3 E3:3 | A2:6",
    harmony: "Am | G | D | G | C | G/B | Am:3 Em:3 | A5",
    grips:
      "A2+E3+C4 | G2+G3+B3 | D3+F#3+A3 | G2+G3+B3 | C3+G3+C4 | B2+D3+G3 |" +
      "A2+E3+C4:3 E3+G3+B3:3 | A2+E3+A3",
  },
  interludes: [
    {
      bass: "A2:6 | B2:6 | C3:6 | D3:6 | B2:6 | A2:6",
      harmony: "Am | G/B | C | D | E/B | A5",
      grips:
        "A2+E3+C4 | B2+D3+B3 | C3+E3+G3 | D3+F#3+A3 | B2+D#3+G#3 | A2+E3+A3",
    },
    {
      bass: "A2:6 | C3:6 | G2:6 | A2:6",
      harmony: "Am | C | G | A5",
      grips: "A2+E3+C4 | C3+G3+C4 | G2+G3+B3 | A2+E3+A3",
    },
  ],
};

const renaissance: AgeScore = {
  id: "renaissance",
  mode: "D minor, Picardy close",
  tonic: D,
  scale: mode(D, MINOR),
  beatsPerBar: 4,
  beat: 60 / 66,
  // Prepared 9-8 (bar 2), 4-3 (bars 4 and 7); half close on a Phrygian bass.
  theme: {
    melody:
      "D4:1.5 E4:.5 A4:2 | G4:1.5 F4:.5 E4:2 | F4:1.5 G4:.5 A4:1 D4:1 | E4:4 |" +
      "D4:1.5 E4:.5 A4:2 | C5:1.5 Bb4:.5 A4:2 | G4:1 F4:1 E4:2 | D4:4",
    alto:
      "A3:1.5 B3:.5 D4:2 | -:1 C4:3 | C4:2 A3:1 G3:1 | E3:2 A3:2 |" +
      "-:2 C4:2 | -:1.5 D4:2.5 | -:3 C#4:.5 B3:.25 C#4:.25 | D4:4",
    tenor:
      "F3:4 | E3:4 | A3:1.5 G3:.5 F3:1 D3:1 | -:2 C#3:2 |" +
      "D3:1 F3:1 E3:2 | F3:2 A3:2 | Bb3:2 G3:2 | F#3:4",
    bass:
      "D3:3 Bb2:1 | C3:2 A2:1 C3:1 | F3:1.5 E3:.5 D3:1 Bb2:1 | A2:4 |" +
      "D2:1 D3:1 C3:2 | A2:1.5 G2:.5 F2:2 | G2:1 D3:1 A2:2 | D2:4",
    harmony:
      "Dm:3 Bbmaj7:1 | C:2 Am:1 C:1 | F:2 Dm:1 Gm/Bb:1 | A:4 |" +
      "Dm:2 Am/C:2 | F/A:2 Dm/F:2 | Gm:1 Bb/D:1 A7:2 | D:4",
  },
  // Three-part imitation on the head motif, then a full close.
  second: {
    melody:
      "r:4 | r:4 | A4:1.5 B4:.5 E5:2 | D5:1.5 C5:.5 B4:2 |" +
      "A4:1.5 G4:.5 A4:2 | Bb4:1.5 A4:.5 G4:2 | A4:1 G4:1 E4:2 | F#4:4",
    alto:
      "D4:1.5 E4:.5 A4:2 | G4:1.5 F4:.5 E4:2 | F4:1 D4:1 C4:2 | D4:1 F4:1 G4:1 G#4:1 |" +
      "F4:1.5 E4:.5 C4:2 | D4:3 C4:1 | -:1 D4:2 C#4:1 | D4:4",
    tenor: "r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:2 A3:2 | -:4",
    bass:
      "r:4 | r:4 | r:4 | r:4 |" +
      "D3:1.5 E3:.5 A3:2 | G3:1.5 F3:.5 E3:2 | F3:1 Bb2:1 A2:2 | D2:4",
    harmony:
      "Dm:4 | C:2 Am:2 | F:2 Am:2 | Dm:2 E7:2 | Dm:2 Am:2 | Gm:2 C/E:2 | F:1 Gm/Bb:1 A:2 | D:4",
  },
  interludes: [
    // La Folia, for whoever recognizes it.
    {
      bass: "D3:4 | A2:4 | D3:4 | C3:4 | F2:4 | C3:4 | D3:2 A2:2 | D3:4",
      harmony: "Dm | A | Dm | C | F | C | Dm:2 A:2 | D",
    },
    {
      bass: "D3:2 Bb2:2 | F2:2 G2:2 | A2:4 | D3:4",
      harmony: "Dm:2 Gm/Bb:2 | Dm/F:2 Gm:2 | Asus4:2 A:2 | D",
    },
  ],
};

// The bass falls by semitone through the first half: the old lament.
const industrial: AgeScore = {
  id: "industrial",
  mode: "G minor, trio in B flat",
  tonic: G,
  scale: mode(G, MINOR),
  beatsPerBar: 3,
  beat: 60 / 104,
  theme: {
    melody:
      "G4:2 A4:1 | D5:3 | C5:2 Bb4:1 | A4:3 | Bb4:2 C5:1 | D5:2 G4:1 | A4:3 | -:2 F#4:1 |" +
      "G4:2 A4:1 | D5:3 | F5:2 Eb5:1 | D5:3 | C5:2 Bb4:1 | A4:2 F#4:1 | G4:3 | -:2 r:1",
    counter:
      "r:3 | A3:2 Bb3:1 | D4:2 C4:1 | C#4:3 | D4:2 Bb3:1 | G3:3 | C4:2 Bb3:1 | A3:3 |" +
      "Bb3:3 | G3:2 D4:1 | C4:2 Bb3:1 | F4:3 | Eb4:3 | C4:2 A3:1 | Bb3:3 | G3:2 r:1",
    bass:
      "G2:3 | F#2:3 | F2:3 | E2:3 | Eb2:3 | D2:3 | D2:3 | D2:3 |" +
      "G2:3 | Bb2:3 | C3:3 | D3:3 | Eb3:2 C3:1 | D3:3 | G2:3 | G2:3",
    harmony:
      "Gm | D7/F# | Bb/F | A7/E | Ebmaj7 | Gm/D | D7sus4 | D7 |" +
      "Gm | Gm/Bb | Cm7 | Bb/D | Cm/Eb | D7 | Gm | Gm",
    grips:
      "G2+G3+Bb3+D4 | F#2+A3+C4+D4 | F2+F3+Bb3+D4 | E2+G3+A3+C#4 |" +
      "Eb2+G3+Bb3+D4 | D2+G3+Bb3+D4 | D2+G3+A3+C4 | D2+F#3+A3+C4 |" +
      "G2+D3+G3+Bb3 | Bb2+D3+G3+Bb3 | C3+Eb3+G3+Bb3 | D3+F3+Bb3+D4 |" +
      "Eb3+G3+C4 | D3+F#3+A3+C4 | G2+D3+G3+Bb3 | G2+D3+G3+Bb3",
  },
  second: {
    melody:
      "F5:2 Eb5:1 | Bb4:3 | C5:2 D5:1 | C5:3 | D5:2 C5:1 | G4:3 | A4:2 Bb4:1 | C5:2 r:1 |" +
      "F5:2 Eb5:1 | Bb4:3 | G5:2 F5:1 | Eb5:3 | D5:2 C5:1 | F4:2 A4:1 | Bb4:3 | -:2 r:1",
    bass:
      "Bb2:3 | D3:3 | C3:3 | A2:3 | G2:3 | C3:3 | F2:3 | A2:3 |" +
      "Bb2:3 | G2:3 | Eb2:3 | Eb2:3 | F2:3 | F2:3 | Bb2:3 | D3:3",
    harmony:
      "Bb | Bb/D | F7/C | F7/A | Gm | Cm7 | F7 | F7/A |" +
      "Bb | Gm | Eb | Ebm | Bb/F | F7 | Bb | D7",
    grips:
      "Bb2+F3+Bb3+D4 | D3+F3+Bb3+D4 | C3+F3+A3+Eb4 | A2+F3+C4+Eb4 |" +
      "G2+D3+Bb3+D4 | C3+Eb3+Bb3+C4 | F2+Eb3+A3+C4 | A2+Eb3+F3+C4 |" +
      "Bb2+D3+F3+Bb3 | G2+D3+G3+Bb3 | Eb2+Eb3+G3+Bb3 | Eb2+Eb3+Gb3+Bb3 |" +
      "F2+D3+F3+Bb3 | F2+Eb3+F3+A3 | Bb2+D3+F3+Bb3 | D3+F#3+A3+C4",
  },
  interludes: [
    // A full circle of fifths.
    {
      bass: "G2:3 | C3:3 | F2:3 | Bb2:3 | Eb2:3 | A2:3 | D2:3 | G2:3",
      harmony: "Gm | Cm7 | F7 | Bbmaj7 | Ebmaj7 | Am7b5 | D7 | Gm",
    },
    {
      bass: "Eb2:3 | F2:3 | G2:3 | D3:3 | Eb3:3 | C3:3 | D3:3 | D2:3",
      harmony: "Eb | F7 | Gm | Bb/D | Ebmaj7 | Cm7 | D7sus4 | D7",
    },
  ],
};

const modern: AgeScore = {
  id: "modern",
  mode: "C minor with Dorian sixths",
  tonic: C,
  scale: mode(C, DORIAN),
  beatsPerBar: 4,
  beat: 60 / 80,
  swing: true,
  theme: {
    melody:
      "C4:1 D4:.5 G4:2.5 | F4:1 Eb4:.5 D4:2 r:.5 | r:.5 Eb4:.5 F4:.5 G4:1 C4:1.5 | D4:3 r:1 |" +
      "C4:1 D4:.5 G4:2.5 | Bb4:1 A4:.5 G4:2 r:.5 | F4:1 Eb4:.5 D4:1 B3:1.5 | C4:3 r:1",
    bass:
      "C3:1 Bb2:1 A2:1 F#2:1 | F2:1 A2:1 C3:1 Bb2:1 | Ab2:1 Eb3:1 C3:1 Eb3:1 | D3:1 Ab2:1 G2:1 B2:1 |" +
      "C3:1 Eb3:1 G3:1 F3:1 | Eb3:1 Bb2:1 D3:1 C#3:1 | D3:1 Ab2:1 G2:1 C#3:1 | C3:1 G2:1 C3:2",
    harmony:
      "Cm9 | F13 | Abmaj9 | Dm7b5:2 G7b9:2 | Cm9 | Ebmaj7#11 | Dm7b5:2 G7:2 | Cm6",
    grips:
      "C3+Eb3+G3+Bb3+D4 | F2+Eb3+G3+A3+D4 | Ab2+Eb3+G3+Bb3+C4 | D3+F3+Ab3+C4:2 G2+F3+Ab3+B3+D4:2 |" +
      "C3+Eb3+G3+Bb3+D4 | Eb3+G3+A3+D4 | D3+F3+Ab3+C4:2 G2+F3+Ab3+B3+Eb4:2 | C3+Eb3+G3+A3+D4",
  },
  second: {
    melody:
      "C5:1 Bb4:.5 G4:2.5 | B4:1 Ab4:.5 G4:2 r:.5 | Bb4:1 G4:.5 Eb4:2.5 | r:.5 E4:.5 G4:.5 Bb4:1 Db5:1.5 |" +
      "C5:1 Ab4:.5 G4:2.5 | G4:1 F4:.5 D4:2 r:.5 | F4:1 Eb4:.5 D4:.5 Bb3:2 | r:.5 C4:.5 D4:.5 Eb4:1 D4:1.5",
    bass:
      "Ab2:1 C3:1 Bb2:1 Ab2:1 | G2:1 B2:1 D3:1 B2:1 | C3:1 G2:1 Bb2:1 B2:1 | C3:1 Bb2:1 G2:1 E2:1 |" +
      "F2:1 G2:1 Ab2:1 C3:1 | Bb2:1 Ab2:1 F2:1 D2:1 | Eb2:1 G2:1 Bb2:1 Eb3:1 | D3:1 Ab2:1 G2:1 B2:1",
    harmony:
      "Abmaj9 | G7b9 | Cm9 | C7b9 | Fm9 | Bb13 | Ebmaj9 | Dm7b5:2 G7b9:2",
    grips:
      "Ab2+Eb3+G3+Bb3+C4 | G2+D3+F3+Ab3+B3 | C3+D3+Eb3+G3+Bb3 | C3+E3+G3+Bb3+Db4 |" +
      "F2+Eb3+G3+Ab3+C4 | Bb2+D3+G3+Ab3+C4 | Eb2+D3+F3+G3+Bb3 | D3+F3+Ab3+C4:2 G2+D3+F3+Ab3+B3:2",
  },
  interludes: [
    {
      bass: "C3:1 D3:1 Eb3:1 G3:1 | F3:1 Eb3:1 C3:1 Ab2:1 | D3:1 F3:1 Ab2:1 A2:1 | G2:1 F2:1 D2:1 B2:1",
      harmony: "Cm9 | Fm9 | Dm7b5 | G7b9",
      grips:
        "C3+Eb3+G3+Bb3+D4 | F3+Ab3+C4+Eb4 | D3+F3+Ab3+C4 | G2+F3+Ab3+B3+D4",
    },
    {
      bass: "C3:1 G2:1 Bb2:1 C3:1 | D3:1 C3:1 Bb2:1 A2:1 | C3:1 G2:1 Eb2:1 G2:1 | F2:1 G2:1 Bb2:1 B2:1",
      harmony: "Cm9 | Bbmaj7 | Cm9 | F13",
      grips:
        "C3+Eb3+G3+Bb3+D4 | D3+F3+A3+D4 | C3+Eb3+G3+Bb3+D4 | F2+Eb3+G3+A3+D4",
    },
  ],
};

// Triads a semitone or a major third apart share almost nothing but the hand.
const atomic: AgeScore = {
  id: "atomic",
  mode: "F minor with hexatonic slides",
  tonic: F,
  scale: mode(F, MINOR),
  beatsPerBar: 4,
  beat: 60 / 60,
  theme: {
    melody:
      "F4:1.5 G4:.5 C5:2 | Bb4:1.5 Ab4:.5 G4:2 | Ab4:1.5 Bb4:.5 C5:1 F4:1 | G4:4 |" +
      "F4:1.5 G4:.5 C5:2 | Eb5:1.5 Db5:.5 C5:2 | Bb4:1.5 Ab4:.5 G4:1.5 E4:.5 | F4:4",
    bass: "F2:4 | Bb2:4 | Ab2:4 | E2:4 | F2:4 | Eb2:4 | Gb2:2 C3:2 | F2:4",
    harmony:
      "Fm9 | Eb/Bb | Dbmaj7/Ab | Em | Fm9 | Abmaj7/Eb | Gbmaj7:2 C7:2 | Fmaj7#11",
  },
  second: {
    melody:
      "r:1 F5:.5 G5:.5 C6:2 | r:4 | r:2 B5:.5 C#6:.5 F#5:1 | r:4 |" +
      "r:1 Ab5:.5 Bb5:.5 Eb5:2 | r:4 | r:2 Bb5:.5 Ab5:.5 G5:1 | r:4",
    bass: "F2:4 | -:4 | F#2:4 | -:4 | Ab2:4 | -:4 | G2:4 | C3:4",
    harmony:
      "Fm9:4 | Fm9:4 | Bm7/F#:4 | Bm7/F#:4 | Abmaj7:4 | Abmaj7:4 | C7sus4/G:4 | C7b9:4",
  },
  interludes: [
    // Once round the hexatonic cycle: F, A, D flat.
    {
      bass: "F2:4 | E2:4 | Db3:4 | C3:4",
      harmony: "Fm9 | Amaj7/E | Dbmaj7 | C7b9",
    },
    {
      bass: "F2:4 | Gb2:4 | F2:4 | E2:4",
      harmony: "Fm9 | Gbmaj7 | Bbm7/F | C7/E",
    },
  ],
};

// Home to D, now major; the industrial lament returns as a falling major scale.
const space: AgeScore = {
  id: "space",
  mode: "D major, Lydian light",
  tonic: D,
  scale: mode(D, [0, 2, 4, 5, 7, 9, 11]),
  beatsPerBar: 4,
  beat: 60 / 76,
  theme: {
    melody:
      "D5:3 E5:1 | A5:4 | G5:3 F#5:1 | E5:4 | F#5:3 G5:1 | A5:2 D5:2 | E5:4 | -:3 r:1 |" +
      "D5:3 E5:1 | A5:4 | C#6:3 B5:1 | A5:4 | G5:2 F#5:2 | E5:3 D5:1 | D5:4 | -:3 r:1",
    counter:
      "r:4 | r:2 C#4:1 E4:1 | D4:4 | B3:2 G#3:2 | B3:3 A3:1 | D4:4 | B3:2 D4:2 | -:2 C#4:2 |" +
      "A3:2 D4:1 F#4:1 | F4:4 | F#4:2 D4:2 | -:4 | B3:2 D4:2 | -:3 C#4:1 | A3:4 | -:3 r:1",
    bass:
      "D3:4 | C#3:4 | B2:4 | G#2:4 | G2:4 | F#2:4 | E2:4 | A2:4 |" +
      "D3:4 | Bb2:4 | G2:4 | F#2:4 | E2:4 | A2:4 | D2:4 | -:4",
    harmony:
      "Dadd9 | F#m7/C# | G/B | E/G# | Gmaj7 | D/F# | Em7 | A7sus4:2 A:2 |" +
      "D | Bbmaj7 | Gmaj7#11 | D/F# | Em9 | A7sus4:3 A7:1 | Dadd9 | Dadd9",
  },
  // Closes with the ages' own cadence: flat six, flat seven, home.
  second: {
    melody:
      "F#5:4 | A5:2 E5:2 | G5:3 F#5:1 | D5:4 | B4:2 D5:2 | C#5:3 E5:1 | D5:4 | E5:4 | F#5:4 | -:3 r:1",
    bass: "B2:4 | A2:4 | G2:4 | F#2:4 | E2:4 | A2:4 | Bb2:4 | C3:4 | D3:4 | D2:4",
    harmony:
      "Bm7 | A | Gmaj7 | D/F# | Em7 | A7 | Bbmaj7 | Cadd9 | Dadd9 | Dadd9",
  },
  interludes: [
    {
      bass: "D3:4 | D3:4 | D3:4 | D3:4",
      harmony: "Dadd9 | E/D | G/D | Dadd9",
    },
    {
      bass: "B2:4 | A2:4 | G2:4 | A2:4 | Bb2:4 | C3:4 | D3:4 | D2:4",
      harmony: "Bm7 | F#m7/A | Gmaj7 | A7sus4 | Bbmaj7 | Cadd9 | Dadd9 | Dadd9",
    },
  ],
};

export const SCORES: readonly AgeScore[] = [
  ancient,
  classical,
  medieval,
  renaissance,
  industrial,
  modern,
  atomic,
  space,
];
