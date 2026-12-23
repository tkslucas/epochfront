import { SCORES, type AgeScore, type Section } from "./scores";
import {
  chords,
  line,
  midi,
  pc,
  random,
  review,
  shuffled,
  voiceLead,
  type Chord,
  type LineNote,
  type Random,
  type VoicedChord,
} from "./theory";

export type Mood = "calm" | "tense" | "war" | "golden";
/** Core always plays; the others sound only while their mood lasts. */
export type Layer = "core" | "tense" | "war" | "golden";

export interface Note {
  /** Beats from the start of the phrase. */
  at: number;
  dur: number;
  midi: number;
  velocity: number;
  instrument: string;
  layer: Layer;
}

export interface Phrase {
  age: number;
  name: string;
  bars: number;
  beatsPerBar: number;
  beats: number;
  notes: Note[];
  harmony: Chord[];
  /** Beats where another age may take over: half and full closes. */
  cuts: number[];
  /** Seconds from the start of the phrase, with swing and ritardando. */
  time(beat: number): number;
}

interface Treatment {
  lead?: string;
  /** Doubles the lead at this interval, for organum. */
  organum?: { instrument: string; steps: number[] };
  shift?: number;
  /** How readily plain notes break into divisions, 0-1. */
  ornament?: number;
  accompany?: { instrument: string; figure: string; step: number };
  bass?: { instrument: string; feel: "written" | "two" };
  pad?: string;
  /** The written inner parts, as a consort. */
  consort?: string;
  counter?: string;
  drone?: string;
  drums?: boolean;
  /** Answers the open bar at each half close. */
  answer?: string;
}

interface Kit {
  steps: number;
  low: string;
  middle: string;
  high: string;
}

export interface Ensemble {
  theme: Treatment[];
  second: Treatment[];
  interlude: Treatment[];
  kit: { low: string; middle: string; high: string };
  calm: Kit;
  war: Kit[];
  ostinato: string;
  call: string;
  shine: string;
  inner: string;
}

const fig = (instrument: string, figure: string, step: number) => ({
  instrument,
  figure,
  step,
});

export const ENSEMBLES: readonly Ensemble[] = [
  {
    theme: [
      {
        lead: "lyre",
        accompany: fig("lyreLow", "0+1 . . . . . . .", 0.5),
        drone: "drone",
        drums: true,
      },
      {
        lead: "flute",
        accompany: fig("lyreLow", "0 . 1 . 2 . . .", 0.5),
        drone: "drone",
        answer: "lyre",
      },
      {
        lead: "lyre",
        ornament: 0.5,
        accompany: fig("lyreLow", "0 . . 1 . . 2 .", 0.5),
        drums: true,
      },
    ],
    second: [
      {
        lead: "flute",
        accompany: fig("lyreLow", "0+1 . . . 2 . . .", 0.5),
        drone: "drone",
      },
      {
        lead: "lyre",
        ornament: 0.3,
        drone: "drone",
        drums: true,
        answer: "flute",
      },
    ],
    interlude: [
      { accompany: fig("lyreLow", "0 . 1 . 2 . 1 .", 0.5), drone: "drone" },
      {
        accompany: fig("lyreLow", "0+1 . . . . . . .", 0.5),
        drone: "drone",
        drums: true,
      },
    ],
    kit: { low: "frameLow", middle: "frameHigh", high: "shaker" },
    calm: { steps: 8, low: "x.......", middle: "...x..x.", high: "........" },
    war: [
      { steps: 8, low: "X..x..X.", middle: "..x..x.x", high: "x.x.x.x." },
      { steps: 8, low: "X..X..x.", middle: "..x.xx.x", high: "x.xxx.x." },
    ],
    ostinato: "lyreLow",
    call: "bullhorn",
    shine: "lyre",
    inner: "lyreLow",
  },
  {
    theme: [
      {
        lead: "aulos",
        accompany: fig("kithara", "0 . 1 2 .", 1),
        drone: "aulosDrone",
      },
      {
        lead: "kithara",
        ornament: 0.5,
        accompany: fig("lyreLow", "0 . . 2 .", 1),
        drums: true,
      },
      {
        lead: "aulos",
        ornament: 0.35,
        accompany: fig("kithara", "0 1 2 3 2", 1),
        drums: true,
      },
    ],
    second: [
      {
        lead: "aulos",
        ornament: 0.2,
        accompany: fig("kithara", "0 . 1 2+3 .", 1),
      },
      {
        lead: "kithara",
        shift: -12,
        ornament: 0.3,
        accompany: fig("lyreLow", "0 . . 1 .", 1),
        drone: "aulosDrone",
      },
    ],
    interlude: [
      { accompany: fig("kithara", "0 1 2 3 2", 1) },
      {
        accompany: fig("kithara", "0 . 1 2+3 .", 1),
        drone: "aulosDrone",
        drums: true,
      },
    ],
    kit: { low: "frameLow", middle: "frameHigh", high: "krotala" },
    calm: { steps: 5, low: "x....", middle: "...x.", high: "....." },
    war: [
      {
        steps: 10,
        low: "X.....X...",
        middle: "....X...x.",
        high: "x.x.x.x.xx",
      },
      {
        steps: 10,
        low: "X.....X.X.",
        middle: "..x.X....x",
        high: "x.x.xxx.x.",
      },
    ],
    ostinato: "kithara",
    call: "salpinx",
    shine: "kithara",
    inner: "lyreLow",
  },
  {
    theme: [
      { lead: "recorder", accompany: fig("lute", "0 . 1 2 . 1", 1) },
      {
        lead: "vielle",
        shift: -12,
        organum: { instrument: "vielleLow", steps: [-5, -12] },
      },
      {
        lead: "lute",
        ornament: 0.5,
        accompany: fig("luteLow", "0 . . 1 . .", 1),
        drums: true,
      },
    ],
    second: [
      {
        lead: "recorder",
        ornament: 0.25,
        accompany: fig("lute", "0 . 1 2 . 1", 1),
        drums: true,
      },
      {
        lead: "lute",
        shift: -12,
        ornament: 0.3,
        drone: "vielleDrone",
        answer: "recorder",
      },
    ],
    interlude: [
      { accompany: fig("lute", "0 1 2 3 2 1", 1) },
      { accompany: fig("lute", "0 . 1 2 . 1", 1), drone: "vielleDrone" },
    ],
    kit: { low: "taborLow", middle: "taborHigh", high: "shaker" },
    calm: { steps: 6, low: "x.....", middle: "..xx..", high: "......" },
    war: [
      { steps: 6, low: "X..X..", middle: "..x.xx", high: "x.xx.x" },
      {
        steps: 12,
        low: "X.....X...x.",
        middle: "....x.x.xxxx",
        high: "x...x.x...x.",
      },
    ],
    ostinato: "vielleLow",
    call: "shawm",
    shine: "recorder",
    inner: "lute",
  },
  {
    theme: [
      { lead: "viol", consort: "viol" },
      { lead: "lute", ornament: 0.55, consort: "lute" },
      { lead: "harpsichord", ornament: 0.35, consort: "harpsichord" },
      {
        lead: "viol",
        ornament: 0.3,
        consort: "viol",
        accompany: fig("lute", "0 . 1 . 2 . 3 .", 0.5),
      },
    ],
    second: [
      { lead: "viol", consort: "viol" },
      { lead: "harpsichord", ornament: 0.15, consort: "harpsichord" },
      { lead: "lute", consort: "lute" },
    ],
    interlude: [
      { accompany: fig("lute", "0 2 1 3 2 1 3 2", 0.5) },
      { accompany: fig("harpsichord", "0 1 2 3 4 3 2 1", 0.5) },
      { accompany: fig("lute", "0 1+2+3 . 2 0 1+2+3 . .", 0.5), pad: "viol" },
    ],
    kit: { low: "bassDrum", middle: "snare", high: "tambourine" },
    calm: { steps: 8, low: "........", middle: "........", high: "........" },
    war: [
      {
        steps: 16,
        low: "X.......X.......",
        middle: "X...x.xxX...x.x.",
        high: "................",
      },
      {
        steps: 16,
        low: "X.......X...x...",
        middle: "X..xx.x.X.xxx.xx",
        high: "................",
      },
    ],
    ostinato: "violLow",
    call: "sackbut",
    shine: "harpsichord",
    inner: "lute",
  },
  {
    theme: [
      { lead: "piano", accompany: fig("pianoLow", "0 1+2+3 1+2+3", 1) },
      {
        lead: "violin",
        accompany: fig("pianoLow", "0 1 2 3 2 1", 0.5),
        counter: "cello",
      },
      {
        lead: "piano",
        shift: 12,
        ornament: 0.35,
        accompany: fig("pianoLow", "0 . 1+2+3", 1),
        pad: "strings",
      },
      {
        lead: "cello",
        shift: -12,
        accompany: fig("piano", "0 1' 2' 3' 2' 1'", 0.5),
      },
    ],
    second: [
      {
        lead: "violin",
        accompany: fig("pianoLow", "0 1+2+3 1+2+3", 1),
        pad: "strings",
      },
      {
        lead: "piano",
        ornament: 0.25,
        accompany: fig("pianoLow", "0 1 2 3 2 1", 0.5),
      },
    ],
    interlude: [
      { accompany: fig("piano", "0 1 2 3 2 1", 0.5) },
      { accompany: fig("piano", "0 . 1 2 3 .", 0.5), pad: "strings" },
    ],
    kit: { low: "bassDrum", middle: "snare", high: "cymbal" },
    calm: { steps: 6, low: "......", middle: "......", high: "......" },
    war: [
      {
        steps: 12,
        low: "X...........",
        middle: "....X...X.xx",
        high: "X...........",
      },
      {
        steps: 12,
        low: "X.......x...",
        middle: "x.x.X.x.X.xx",
        high: "............",
      },
    ],
    ostinato: "cello",
    call: "horn",
    shine: "celesta",
    inner: "cello",
  },
  {
    theme: [
      {
        lead: "muted",
        shift: 12,
        accompany: fig("piano", ". . . 1+2+3+4 . . . .", 0.5),
        bass: { instrument: "upright", feel: "two" },
        drums: true,
      },
      {
        lead: "piano",
        shift: 12,
        ornament: 0.3,
        accompany: fig("pianoLow", "1+2+3+4 . . . . . . .", 0.5),
        bass: { instrument: "upright", feel: "written" },
        drums: true,
      },
      {
        lead: "vibes",
        shift: 12,
        ornament: 0.2,
        bass: { instrument: "upright", feel: "two" },
        pad: "flugel",
      },
    ],
    second: [
      {
        lead: "piano",
        accompany: fig("pianoLow", ". 1+2+3+4 . . . . . .", 0.5),
        bass: { instrument: "upright", feel: "written" },
        drums: true,
      },
      {
        lead: "muted",
        accompany: fig("vibes", ". . . 1+2+3 . . . .", 0.5),
        bass: { instrument: "upright", feel: "two" },
        drums: true,
      },
    ],
    interlude: [
      {
        accompany: fig("piano", "1+2+3+4 . . 1+2+3 . . . .", 0.5),
        bass: { instrument: "upright", feel: "written" },
        drums: true,
      },
      {
        accompany: fig("vibes", "1 . 2 . 3 . 4 .", 0.5),
        bass: { instrument: "upright", feel: "two" },
      },
    ],
    kit: { low: "kick", middle: "brush", high: "ride" },
    calm: { steps: 8, low: "........", middle: "s.x.s.x.", high: "........" },
    war: [
      { steps: 8, low: "X.....x.", middle: "..X...Xx", high: "X.XxX.Xx" },
      { steps: 8, low: "X..x..x.", middle: "..X..xX.", high: "X.XxX.Xx" },
    ],
    ostinato: "upright",
    call: "trombone",
    shine: "vibes",
    inner: "pianoLow",
  },
  {
    theme: [
      { lead: "theremin", pad: "analog" },
      {
        lead: "theremin",
        shift: 12,
        pad: "analog",
        accompany: fig("tape", "1' . . 3' . . 2' .", 0.5),
      },
      {
        lead: "tape",
        shift: 12,
        pad: "analog",
        bass: { instrument: "sub", feel: "written" },
      },
    ],
    second: [
      { lead: "tape", pad: "analog" },
      {
        lead: "tape",
        shift: -12,
        pad: "analog",
        bass: { instrument: "sub", feel: "written" },
      },
    ],
    interlude: [
      { pad: "analog", accompany: fig("tape", "3' . . . . 1' . .", 0.5) },
      { pad: "analog", bass: { instrument: "sub", feel: "written" } },
    ],
    kit: { low: "subKick", middle: "static", high: "geiger" },
    calm: {
      steps: 16,
      low: "................",
      middle: "................",
      high: "................",
    },
    war: [
      {
        steps: 16,
        low: "X...X...X...X...",
        middle: "....x.......x..x",
        high: "x.xx..x.x.x..xx.",
      },
      {
        steps: 16,
        low: "X..X..X.X..X..X.",
        middle: "....X.......X...",
        high: "x.x.xx..x..xx.x.",
      },
    ],
    ostinato: "sequencer",
    call: "sawBrass",
    shine: "tape",
    inner: "sequencer",
  },
  {
    theme: [
      {
        lead: "glow",
        pad: "wide",
        accompany: fig("glass", "1' . 2' . 3' . 2' .", 1),
      },
      { lead: "bells", pad: "wide", counter: "choir" },
      {
        lead: "glow",
        pad: "wide",
        counter: "choir",
        accompany: fig("glass", "1' . 2' 3' . 2' 4' .", 0.5),
      },
    ],
    second: [
      {
        lead: "choir",
        shift: -12,
        pad: "wide",
        accompany: fig("glass", "1' . 2' . 3' . . .", 0.5),
      },
      {
        lead: "bells",
        pad: "wide",
        accompany: fig("harp", "0 1 2 3 4 3 2 1", 0.5),
      },
    ],
    interlude: [
      { pad: "wide", accompany: fig("glass", "0' 1' 2' 3' 4' 3' 2' 1'", 0.5) },
      { pad: "wide", accompany: fig("harp", "0 1 2 3 4 . . .", 0.5) },
    ],
    kit: { low: "subKick", middle: "deepTom", high: "geiger" },
    calm: {
      steps: 16,
      low: "................",
      middle: "................",
      high: "................",
    },
    war: [
      {
        steps: 16,
        low: "X.....x.X.......",
        middle: "...X..X....X..X.",
        high: "x.x.x.x.x.x.x.x.",
      },
      {
        steps: 16,
        low: "X.....X...x.....",
        middle: "X..X..X...X.X.XX",
        high: "x.x.x.x.x.x.x.x.",
      },
    ],
    ostinato: "sequencer",
    call: "horn",
    shine: "bells",
    inner: "harp",
  },
];

/** A bridge leads into a new age: flat six, flat seven, then home. */
export type Kind = "theme" | "second" | "interlude" | "rest" | "bridge";

const ROOTS = "C Db D Eb E F F# G Ab A Bb B".split(" ");

const cache = new Map<
  string,
  {
    melody: LineNote[];
    bass: LineNote[];
    harmony: Chord[];
    voiced: VoicedChord[];
    alto: LineNote[];
    tenor: LineNote[];
    counter: LineNote[];
  }
>();

function read(
  age: number,
  kind: "theme" | "second" | "interlude",
  index: number,
  center: number,
) {
  const key = `${age} ${kind} ${index} ${center}`;
  const known = cache.get(key);
  if (known) return known;
  const score = SCORES[age];
  const bar = score.beatsPerBar;
  const section: Partial<Section> & { bass: string; harmony: string } =
    kind === "interlude"
      ? score.interludes[index % score.interludes.length]
      : score[kind];
  const part = (source?: string) => (source ? line(source, bar) : []);
  const melody = part(section.melody);
  const bass = part(section.bass);
  const alto = part(section.alto);
  const tenor = part(section.tenor);
  const harmony = chords(section.harmony, bar);
  let voiced: VoicedChord[];
  if (section.grips) {
    const grips = section.grips
      .split("|")
      .flatMap((b) => b.trim().split(/\s+/));
    voiced = harmony.map((c, i) => ({
      ...c,
      voices: grips[i].split(":")[0].split("+").map(midi),
    }));
  } else if (alto.length > 0) {
    const parts = [bass, tenor, alto];
    voiced = harmony.map((c) => ({
      ...c,
      voices: parts
        .map((p) => p.find((n) => n.at <= c.at && n.at + n.dur > c.at))
        .flatMap((n) => (n ? [n.midi] : [])),
    }));
  } else {
    voiced = voiceLead(harmony, bass, melody, {
      low: 48,
      center,
      voices: score.id === "ancient" ? 2 : 3,
    });
  }
  const out = {
    melody,
    bass,
    harmony,
    voiced,
    alto,
    tenor,
    counter: part(section.counter),
  };
  cache.set(key, out);
  return out;
}

export function scaleStep(scale: number[], from: number, direction: 1 | -1) {
  let p = from + direction;
  while (!scale.includes(pc(p))) p += direction;
  return p;
}

/** The scale bent to a chord: a C sharp in the harmony retires the C natural. */
export function modeOver(scale: number[], chord: Chord): number[] {
  const foreign = chord.tones.filter((t) => !scale.includes(t));
  if (foreign.length === 0) return scale;
  const kept = scale.filter(
    (s) =>
      chord.tones.includes(s) ||
      !foreign.some((t) => pc(s - t) === 1 || pc(t - s) === 1),
  );
  return [...kept, ...foreign];
}

/** Divisions in the manner of Ortiz: long notes run toward the next one. */
export function ornament(
  melody: LineNote[],
  {
    scale,
    harmony,
    against,
  }: { scale: number[]; harmony: Chord[]; against: LineNote[][] },
  small: number,
  density: number,
  rng: Random,
): LineNote[] {
  const out: LineNote[] = [];
  melody.forEach((note, i) => {
    const next = melody[i + 1];
    const adjoining = next && Math.abs(next.at - note.at - note.dur) < 1e-6;
    if (!adjoining || note.dur < small * 2 || rng() >= density) {
      out.push(note);
      return;
    }
    const mode = modeOver(scale, chordAt(harmony, next.at - small));
    const gap = next.midi - note.midi;
    const direction = gap > 0 ? 1 : -1;
    const run: number[] = [];
    if (Math.abs(gap) >= 3) {
      // Fill the leap from its far side, so the run arrives by step.
      let p = scaleStep(mode, next.midi, -direction as 1 | -1);
      while (run.length < 2 && (p - note.midi) * direction > 0) {
        run.unshift(p);
        p = scaleStep(mode, p, -direction as 1 | -1);
      }
      if (note.dur < small * (run.length + 1.5)) run.splice(0, run.length - 1);
    } else if (gap !== 0 && note.dur >= small * 4) {
      run.push(scaleStep(mode, note.midi, -direction as 1 | -1), note.midi);
    }
    const spent = run.length * small;
    const divided = [
      { ...note, dur: note.dur - spent },
      ...run.map((midi, k) => ({
        midi,
        dur: small,
        at: note.at + note.dur - spent + k * small,
      })),
    ];
    const clumsy = against.some(
      (part) => review([part, [...out.slice(-1), ...divided, next]]).length > 0,
    );
    out.push(...(clumsy ? [note] : divided));
  });
  return out;
}

const chordAt = (harmony: Chord[], at: number) =>
  harmony.find((c) => c.at + c.dur > at + 1e-6) ?? harmony[harmony.length - 1];

/** A line of even notes through the middle: chord tones on the beat. */
function innerLine(
  harmony: Chord[],
  scale: number[],
  step: number,
  bar: number,
): LineNote[] {
  const out: LineNote[] = [];
  let p = 60;
  let direction: 1 | -1 = 1;
  for (const chord of harmony) {
    const mode = modeOver(scale, chord);
    for (let at = chord.at; at < chord.at + chord.dur - 1e-6; at += step) {
      const inside = Math.round((at - chord.at) / step);
      // Five is a cretic, six is two threes, anything else goes in pairs.
      const strong =
        bar === 5
          ? [0, 2, 3].includes(inside % 5)
          : inside % (bar === 6 ? 3 : 2) === 0;
      if (strong) {
        if (p > 65) direction = -1;
        if (p < 56) direction = 1;
        let q = p;
        while (!chord.tones.includes(pc(q))) q += direction;
        p = q;
      } else p = scaleStep(mode, p, direction);
      out.push({ at, dur: step, midi: p });
    }
  }
  return out;
}

export interface Request {
  age: number;
  kind: Kind;
  treatment: number;
  mood: Mood;
  index?: number;
}

export function compose(request: Request, rng: Random): Phrase {
  const { age, kind, mood } = request;
  const score = SCORES[age];
  const ensemble = ENSEMBLES[age];
  const bar = score.beatsPerBar;
  const notes: Note[] = [];
  const near = (spread: number) => (rng() - 0.5) * spread;
  const add = (
    instrument: string,
    layer: Layer,
    at: number,
    dur: number,
    midi: number,
    velocity: number,
  ) =>
    notes.push({
      instrument,
      layer,
      dur,
      midi,
      at: Math.max(0, at + near(0.02)),
      velocity: Math.min(1, Math.max(0.05, velocity + near(0.06))),
    });

  let bars: number;
  let harmony: Chord[];
  let treatment: Treatment = {};
  let melody: LineNote[] = [];
  let bass: LineNote[] = [];
  let voiced: VoicedChord[] = [];

  if (kind === "rest") {
    const long = Math.max(1, Math.round(4.5 / (bar * score.beat)));
    bars =
      mood === "calm" ? long + Math.floor(rng() * 2) : Math.max(1, long - 1);
    if (mood === "war") bars = Math.max(2, bars);
    const minor = !score.scale.includes(pc(score.tonic + 4));
    const symbol = ROOTS[score.tonic];
    harmony = Array.from({ length: bars }, (_, i) => ({
      ...chords(symbol + (age === 0 ? "5" : minor ? "m" : ""), bar)[0],
      at: i * bar,
    }));
  } else if (kind === "bridge") {
    bars = 2;
    treatment = { ...ensemble.interlude[0], drums: false, drone: undefined };
    const flatSix = 43 + pc(score.tonic - 4 - 43);
    bass = [flatSix, flatSix + 2].map((midi, i) => ({
      at: i * bar,
      dur: bar,
      midi,
    }));
    harmony = chords(bass.map((n) => ROOTS[pc(n.midi)]).join(" | "), bar);
    voiced = voiceLead(harmony, bass, [], { low: 48 });
  } else {
    const choices = ensemble[kind];
    treatment = choices[request.treatment % choices.length];
    const center = rng() < 0.5 ? 58 : 61;
    const music = read(age, kind, request.index ?? 0, center);
    ({ harmony, voiced, bass } = music);
    bars = Math.round(harmony.reduce((sum, c) => sum + c.dur, 0) / bar);
    melody = treatment.ornament
      ? ornament(
          music.melody,
          {
            scale: score.scale,
            harmony,
            against: treatment.consort
              ? [bass, music.tenor, music.alto]
              : [bass],
          },
          0.5,
          treatment.ornament,
          rng,
        )
      : music.melody;
    if (treatment.shift)
      melody = melody.map((n) => ({ ...n, midi: n.midi + treatment.shift! }));

    if (treatment.consort) {
      const under = treatment.consort;
      const deep = under === "viol" ? "violLow" : under;
      for (const n of music.alto) add(under, "core", n.at, n.dur, n.midi, 0.42);
      for (const n of music.tenor) add(under, "core", n.at, n.dur, n.midi, 0.4);
      for (const n of bass) add(deep, "core", n.at, n.dur, n.midi, 0.48);
    }
    if (treatment.counter)
      for (const n of music.counter)
        add(treatment.counter, "core", n.at, n.dur, n.midi, 0.42);
  }
  const beats = bars * bar;

  // Each half swells to its highest note and settles.
  const half = beats / 2;
  const highest = Math.max(...melody.map((n) => n.midi));
  const above = highest > 85 ? 0 : 12;
  const below = highest > 80 ? 24 : 12;
  melody.forEach((n) => {
    const part = melody.filter(
      (m) => Math.floor(m.at / half) === Math.floor(n.at / half),
    );
    const peak = part.reduce((a, b) => (b.midi > a.midi ? b : a));
    const reach = Math.max(peak.at % half, half - (peak.at % half), 1);
    const arch = 1 - Math.abs(n.at - peak.at) / reach;
    const accent = n.at % bar === 0 ? 0.06 : 0;
    const velocity = 0.52 + 0.2 * arch + accent;
    if (treatment.lead)
      add(treatment.lead, "core", n.at, n.dur, n.midi, velocity);
    for (const step of treatment.organum?.steps ?? []) {
      let p = n.midi + step;
      // A sharpened cadence note keeps its strict parallel; others stay in mode.
      const inMode = (m: number) => score.scale.includes(pc(m));
      if (inMode(n.midi) && !inMode(p)) p += 1;
      add(
        treatment.organum!.instrument,
        "core",
        n.at,
        n.dur,
        p,
        velocity - 0.12,
      );
    }
    add(ensemble.shine, "golden", n.at, n.dur, n.midi + above, velocity - 0.15);
    add(ensemble.call, "war", n.at, n.dur, n.midi - below, velocity);
  });

  if (treatment.accompany) {
    const { instrument, figure, step } = treatment.accompany;
    const steps = figure.split(" ");
    for (const chord of voiced) {
      const count = Math.round(chord.dur / step);
      for (let k = 0; k < count; k++) {
        const token = steps[k % steps.length];
        if (token === ".") continue;
        const at = chord.at + k * step;
        const picks = token.split("+");
        picks.forEach((pick, strum) => {
          const n = Number.parseInt(pick);
          const up = pick.endsWith("'") ? 12 : 0;
          const size = chord.voices.length;
          const p = chord.voices[n % size] + (n >= size ? 12 : 0) + up;
          const velocity =
            n === 0 ? 0.46 : 0.34 - (picks.length > 1 ? 0.04 : 0);
          const ring = Math.max(step, chord.at + chord.dur - at);
          add(instrument, "core", at + strum * 0.018, ring, p, velocity);
        });
      }
    }
  }

  if (treatment.pad)
    for (const chord of joined(voiced, treatment.pad))
      add(treatment.pad, "core", chord.at, chord.dur, chord.midi, 0.36);

  if (treatment.bass) {
    const { instrument, feel } = treatment.bass;
    const written =
      feel === "written" ? bass : bass.filter((n) => n.at % 2 === 0);
    for (const n of written)
      add(
        instrument,
        "core",
        n.at,
        feel === "two" ? 2 : n.dur,
        n.midi,
        n.at % bar === 0 ? 0.55 : 0.46,
      );
  }

  if (treatment.drone)
    for (let at = 0; at < beats; at += half)
      for (const step of [0, 7])
        add(
          treatment.drone,
          "core",
          at,
          half,
          near48(score.tonic) + step,
          0.35,
        );

  if (treatment.answer && voiced.length > 0)
    for (const at of [half - bar, beats - bar]) {
      const chord = voiced.find((c) => c.at <= at && c.at + c.dur > at)!;
      const upper = chord.voices.slice(1);
      [0, 1, 2].forEach((k) => {
        const p = upper[k % upper.length] + 12 + (k >= upper.length ? 12 : 0);
        add(
          treatment.answer!,
          "core",
          at + bar / 2 + k * (bar / 8),
          k === 2 ? bar / 4 : bar / 8,
          p,
          0.32,
        );
      });
    }

  if (treatment.drums) drums(ensemble.calm, "core", 0.75);
  layers();
  notes.sort((a, b) => a.at - b.at);

  const plain = mood === "war" || kind === "rest" || kind === "bridge";
  const slow = plain ? 0 : 0.11 * bar * score.beat;
  return {
    age,
    name: kind === "rest" ? "rest" : `${kind} ${request.treatment}`,
    bars,
    beatsPerBar: bar,
    beats,
    notes,
    harmony,
    cuts:
      melody.length > 0
        ? [half, beats]
        : Array.from({ length: Math.ceil(bars / 2) }, (_, i) =>
            Math.min(beats, (i + 1) * 2 * bar),
          ),
    time(beat) {
      let b = beat;
      if (score.swing) {
        const part = b - Math.floor(b);
        b += part < 0.5 ? part * 0.28 : 0.14 * (1 - part) * 2;
      }
      const last = Math.max(0, (beat - (beats - bar)) / bar);
      return b * score.beat + slow * last * last;
    },
  };

  function drums(kit: Kit, layer: Layer, level: number) {
    const size = bar / kit.steps;
    for (let b = 0; b < bars; b++)
      for (const lane of ["low", "middle", "high"] as const)
        [...kit[lane]].forEach((mark, k) => {
          if (mark === ".") return;
          if (mark === "x" && rng() < 0.08) return;
          const instrument = mark === "s" ? "brushSwirl" : ensemble.kit[lane];
          add(
            instrument,
            layer,
            b * bar + k * size,
            size,
            60,
            level * (mark === "X" ? 0.9 : 0.5),
          );
        });
  }

  function layers() {
    const root = near48(score.tonic);
    const compound = bar === 5 || bar === 6;
    const step = compound ? 1 : 0.5;

    // Tense: a heartbeat, and the dominant repeated under everything.
    for (let b = 0; b < bars; b++) {
      add("heart", "tense", b * bar, 1, 40, 0.75);
      add("heart", "tense", b * bar + step, 1, 40, 0.45);
      if (bar === 4) add("heart", "tense", b * bar + 2, 1, 40, 0.5);
      if (b % 4 === 0)
        for (const p of [root, root + 7])
          add("tremor", "tense", b * bar, bar * Math.min(4, bars - b), p, 0.4);
    }

    // War: the head motif ground into an ostinato, over drums with fills.
    for (const chord of harmony) {
      const base = 40 + pc(chord.bass - 40);
      const fifth = chord.tones.find((t) =>
        [6, 7].includes(pc(t - chord.bass)),
      );
      const top = base + (fifth === undefined ? 12 : pc(fifth - chord.bass));
      const second = base + 2;
      const passing = score.scale.includes(pc(second)) ? second : base;
      const cell = compound ? [base, passing, top] : [base, base, passing, top];
      const count = Math.round(chord.dur / step);
      for (let k = 0; k < count; k++) {
        const strong = k % cell.length === 0;
        add(
          ensemble.ostinato,
          "war",
          chord.at + k * step,
          step * 0.8,
          cell[k % cell.length],
          strong ? 0.6 : 0.42,
        );
      }
    }
    const kit = ensemble.war[Math.floor(rng() * ensemble.war.length)];
    drums(kit, "war", 0.9);
    for (let b = 3; b < bars; b += 4)
      for (let k = 0; k < 4; k++)
        add(
          ensemble.kit.middle,
          "war",
          (b + 1) * bar - (4 - k) * (step / 2),
          step / 2,
          60,
          0.35 + k * 0.13,
        );
    if (melody.length === 0)
      [0, 2, 7].forEach((degree, k) => {
        const at = [0, 1.5, 2][k] * (bar / 4);
        add(
          ensemble.call,
          "war",
          at,
          k === 2 ? bar / 2 : bar / 8,
          root + 12 + degree,
          0.55,
        );
      });

    // Golden: the shine above is joined by a moving middle.
    for (const n of innerLine(harmony, score.scale, step, bar))
      add(ensemble.inner, "golden", n.at, n.dur, n.midi, 0.3);
  }
}

const near48 = (tonic: number) => 43 + pc(tonic - 43);

/** Ties the voices that stay put from chord to chord. */
function joined(voiced: VoicedChord[], instrument: string): LineNote[] {
  const out: LineNote[] = [];
  const skip = instrument === "strings" || instrument === "flugel" ? 1 : 0;
  const count = Math.max(0, ...voiced.map((c) => c.voices.length));
  for (let v = skip; v < count; v++) {
    let held: LineNote | undefined;
    for (const chord of voiced) {
      const midi = chord.voices[v];
      if (midi === undefined) held = undefined;
      else if (held && held.midi === midi && held.dur < 8)
        held.dur += chord.dur;
      else out.push((held = { at: chord.at, dur: chord.dur, midi }));
    }
  }
  return out;
}

/** Chooses what comes next, so that nothing returns in the same dress soon. */
export class Composer {
  private readonly rng: Random;
  private age = -1;
  private step = 0;
  private bags = new Map<string, number[]>();

  constructor(seed: number) {
    this.rng = random(seed);
  }

  bridge(age: number, mood: Mood): Phrase {
    return compose({ age, kind: "bridge", mood, treatment: 0 }, this.rng);
  }

  next(age: number, mood: Mood): Phrase {
    if (age !== this.age) {
      this.age = age;
      this.step = 0;
      this.bags.clear();
    }
    const form: Exclude<Kind, "bridge">[] = [
      "theme",
      "rest",
      "second",
      "rest",
      "interlude",
      "theme",
      "rest",
      "interlude",
      "rest",
      "second",
      "theme",
      "rest",
    ];
    const kind = form[this.step % form.length];
    const first = this.step === 0;
    this.step++;
    if (kind === "rest")
      return compose({ age, kind, mood, treatment: 0 }, this.rng);
    return compose(
      {
        age,
        kind,
        mood,
        treatment: first ? 0 : this.draw(kind, ENSEMBLES[age][kind].length),
        index:
          kind === "interlude"
            ? this.draw("progression", SCORES[age].interludes.length)
            : 0,
      },
      this.rng,
    );
  }

  private draw(name: string, size: number): number {
    let bag = this.bags.get(name);
    if (!bag || bag.length === 0) {
      const last =
        bag === undefined && name === "theme"
          ? 0
          : this.bags.get(`${name} last`)?.[0];
      bag = shuffled([...Array(size).keys()], this.rng);
      if (bag[bag.length - 1] === last) bag.reverse();
      this.bags.set(name, bag);
    }
    const pick = bag.pop()!;
    this.bags.set(`${name} last`, [pick]);
    return pick;
  }
}

export type { AgeScore };
