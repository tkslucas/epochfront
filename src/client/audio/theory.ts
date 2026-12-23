/** Pitches are MIDI numbers, times are beats. Everything here is pure. */
export interface LineNote {
  at: number;
  dur: number;
  midi: number;
}

export interface Chord {
  at: number;
  dur: number;
  symbol: string;
  root: number;
  /** Pitch classes, root first. */
  tones: number[];
  bass: number;
}

export interface VoicedChord extends Chord {
  /** Bass first, then the upper voices from low to high. */
  voices: number[];
}

const LETTERS: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};
const NAMES = "C C# D Eb E F F# G Ab A Bb B".split(" ");

export const pc = (midi: number) => ((midi % 12) + 12) % 12;
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export const noteName = (midi: number) =>
  NAMES[pc(midi)] + (Math.floor(midi / 12) - 1);

function pitchClass(name: string): number {
  let value = LETTERS[name[0]];
  for (const mark of name.slice(1)) value += mark === "#" ? 1 : -1;
  return pc(value);
}

export function midi(name: string): number {
  const match = /^([A-G][#b]*)(\d)$/.exec(name);
  if (!match) throw new Error(`Not a note: ${name}`);
  let value = LETTERS[match[1][0]];
  for (const mark of match[1].slice(1)) value += mark === "#" ? 1 : -1;
  return value + 12 * (Number(match[2]) + 1);
}

/**
 * Reads "D4:1.5 E4:.5 | -:1 r:1": pitch and beats, `r` rests, `-` holds the
 * note before it. Every bar must add up.
 */
export function line(source: string, beatsPerBar: number): LineNote[] {
  const notes: LineNote[] = [];
  source.split("|").forEach((bar, index) => {
    let at = index * beatsPerBar;
    for (const token of bar.trim().split(/\s+/)) {
      const [name, beats] = token.split(":");
      const dur = Number(beats);
      if (name === "-") notes[notes.length - 1].dur += dur;
      else if (name !== "r") notes.push({ at, dur, midi: midi(name) });
      at += dur;
    }
    if (Math.abs(at - (index + 1) * beatsPerBar) > 1e-6)
      throw new Error(`Bar ${index + 1} is off by a beat: ${bar}`);
  });
  return notes;
}

const QUALITIES: Record<string, number[]> = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  "5": [0, 7],
  "6": [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  "7": [0, 4, 10, 7],
  m7: [0, 3, 10, 7],
  maj7: [0, 4, 11, 7],
  m7b5: [0, 3, 6, 10],
  "7b9": [0, 4, 10, 1],
  "9": [0, 4, 10, 2],
  m9: [0, 3, 10, 2],
  maj9: [0, 4, 11, 2],
  add9: [0, 4, 2, 7],
  madd9: [0, 3, 2, 7],
  sus4: [0, 5, 7],
  "7sus4": [0, 5, 10, 7],
  "9sus4": [0, 5, 10, 2],
  "maj7#11": [0, 4, 11, 6],
  "13": [0, 4, 10, 9],
};

export function chords(source: string, beatsPerBar: number): Chord[] {
  const out: Chord[] = [];
  source.split("|").forEach((bar, index) => {
    let at = index * beatsPerBar;
    const tokens = bar.trim().split(/\s+/);
    for (const token of tokens) {
      const [symbol, beats] = token.split(":");
      const dur = beats ? Number(beats) : beatsPerBar / tokens.length;
      const [name, slash] = symbol.split("/");
      const match = /^([A-G][#b]?)(.*)$/.exec(name);
      const quality = match && QUALITIES[match[2]];
      if (!match || !quality) throw new Error(`Not a chord: ${symbol}`);
      const root = pitchClass(match[1]);
      const tones = quality.map((step) => pc(root + step));
      const bass = slash ? pitchClass(slash) : root;
      out.push({ at, dur, symbol, root, tones, bass });
      at += dur;
    }
  });
  return out;
}

const soundingAt = (notes: LineNote[], at: number) =>
  notes.find((n) => n.at <= at + 1e-6 && n.at + n.dur > at + 1e-6);

/** Whether two voices move in parallel perfect fifths or octaves. */
export function parallelPerfect(
  low: number,
  high: number,
  nextLow: number,
  nextHigh: number,
): boolean {
  if (low === nextLow || high === nextHigh) return false;
  const interval = pc(high - low);
  if (interval !== 0 && interval !== 7) return false;
  if (pc(nextHigh - nextLow) !== interval) return false;
  return Math.sign(nextLow - low) === Math.sign(nextHigh - high);
}

export interface VoicingOptions {
  voices?: number;
  low?: number;
  high?: number;
  /** Shifts the preferred register, so repeats needn't be voiced alike. */
  center?: number;
}

/**
 * Voices the upper parts over a given bass and under a given melody: least
 * motion, no parallel fifths or octaves, sevenths fall and leading notes rise.
 */
export function voiceLead(
  progression: Chord[],
  bass: LineNote[],
  melody: LineNote[],
  { voices = 3, low = 52, high = 69, center = 60 }: VoicingOptions = {},
): VoicedChord[] {
  interface Node {
    pitches: number[];
    /** Every sounding voice: bass, upper parts, melody. */
    all: number[];
    cost: number;
    from: Node | undefined;
  }
  let layer: Node[] = [];
  let previous: Chord | undefined;
  for (const chord of progression) {
    const bassMidi = soundingAt(bass, chord.at)?.midi ?? 36 + chord.bass;
    const over = melody.filter(
      (n) =>
        n.at < chord.at + chord.dur - 1e-6 && n.at + n.dur > chord.at + 1e-6,
    );
    const ceiling = Math.min(high, ...over.map((n) => n.midi - 1));
    const top = soundingAt(melody, chord.at)?.midi;
    let roof = Math.max(ceiling, low + 14);
    let options = spell(chord, bassMidi, voices, low, roof);
    while (options.length === 0 && roof < 96)
      options = spell(chord, bassMidi, voices, low, (roof += 2));
    options.sort((a, b) => a.cost - b.cost);
    options = options.slice(0, 26);
    const next: Node[] = options.map(({ pitches, cost }) => {
      const register = Math.abs(
        pitches.reduce((sum, p) => sum + p, 0) / pitches.length - center,
      );
      const own = cost + register * 0.35;
      const all = [bassMidi, ...pitches];
      if (top !== undefined) all.push(top);
      if (layer.length === 0 || !previous)
        return { pitches, all, cost: own, from: undefined };
      let best: Node | undefined;
      let bestCost = Infinity;
      for (const node of layer) {
        if (node.cost + own >= bestCost) continue;
        const total =
          node.cost + own + motion(previous, chord, node.all, all, voices);
        if (total < bestCost) {
          bestCost = total;
          best = node;
        }
      }
      return { pitches, all, cost: bestCost, from: best };
    });
    layer = next;
    previous = chord;
  }
  let node: Node | undefined = layer.reduce((a, b) =>
    b.cost < a.cost ? b : a,
  );
  const result: VoicedChord[] = [];
  for (let i = progression.length - 1; i >= 0 && node; i--) {
    result.unshift({
      ...progression[i],
      voices: [node.all[0], ...node.pitches],
    });
    node = node.from;
  }
  return result;
}

function spell(
  chord: Chord,
  bass: number,
  voices: number,
  low: number,
  high: number,
): { pitches: number[]; cost: number }[] {
  const pool: number[] = [];
  for (let p = Math.max(low, bass + 3); p <= high; p++)
    if (chord.tones.includes(pc(p))) pool.push(p);
  const out: { pitches: number[]; cost: number }[] = [];
  const pick = (from: number, chosen: number[]) => {
    if (chosen.length === voices) {
      const heard = new Set([pc(bass), ...chosen.map(pc)]);
      let cost = 0;
      // The third gives a chord its color, then the seventh or added note.
      chord.tones.forEach((tone, i) => {
        if (!heard.has(tone)) cost += [6, 30, 14, 3][i] ?? 3;
      });
      const third = chord.tones[1];
      if (chosen.filter((p) => pc(p) === third).length > 1) cost += 6;
      if (pc(bass) === third && chosen.some((p) => pc(p) === third)) cost += 5;
      for (let i = 1; i < chosen.length; i++) {
        const gap = chosen[i] - chosen[i - 1];
        if (gap > 9) cost += gap - 9;
        if (gap === 1) cost += 5;
      }
      if (chosen[0] - bass < 5 && bass < 48) cost += 8;
      out.push({ pitches: chosen, cost });
      return;
    }
    for (let i = from; i < pool.length; i++) pick(i + 1, [...chosen, pool[i]]);
  };
  pick(0, []);
  return out;
}

function motion(
  before: Chord,
  after: Chord,
  old: number[],
  now: number[],
  voices: number,
): number {
  let cost = 0;
  const shared = Math.min(old.length, now.length);
  for (let i = 0; i < shared; i++) {
    if (i > 0 && i <= voices) {
      const step = Math.abs(now[i] - old[i]);
      cost += step <= 2 ? step * 0.6 : step * 1.3;
    }
    for (let j = i + 1; j < shared; j++)
      if (parallelPerfect(old[i], old[j], now[i], now[j])) cost += 60;
  }
  if (pc(before.root - after.root) !== 7) return cost;
  // Falling a fifth: the seventh steps down, the leading note rises.
  const seventh = pc(before.root + 10);
  const leading = pc(before.root + 4);
  for (let i = 1; i <= voices; i++) {
    const step = now[i] - old[i];
    if (pc(old[i]) === seventh && (step > 0 || step < -2)) cost += 7;
    if (pc(old[i]) === leading && step !== 1 && step !== 0) cost += 5;
  }
  return cost;
}

export interface Finding {
  at: number;
  what: string;
}

/** What a harmony teacher would circle between simultaneous voices. */
export function review(voices: LineNote[][]): Finding[] {
  const found: Finding[] = [];
  const times = [...new Set(voices.flat().map((n) => n.at))].sort(
    (a, b) => a - b,
  );
  const at = (v: number, t: number) => soundingAt(voices[v], t)?.midi;
  for (let k = 1; k < times.length; k++)
    for (let i = 0; i < voices.length; i++)
      for (let j = i + 1; j < voices.length; j++) {
        const [a, b] = [at(i, times[k - 1]), at(j, times[k - 1])];
        const [c, d] = [at(i, times[k]), at(j, times[k])];
        if (a === undefined || b === undefined) continue;
        if (c === undefined || d === undefined) continue;
        const names = `${noteName(a)}-${noteName(b)} to ${noteName(c)}-${noteName(d)}`;
        if (parallelPerfect(a, b, c, d))
          found.push({ at: times[k], what: `parallel ${names}` });
        if (c > d) found.push({ at: times[k], what: `crossing ${names}` });
      }
  return found;
}

export type Random = () => number;

export function random(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: readonly T[], rng: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
