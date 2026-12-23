import { describe, expect, it } from "vitest";
import {
  compose,
  Composer,
  ENSEMBLES,
  modeOver,
  type Kind,
  type Phrase,
} from "./Composer";
import { CUE_NAMES, cueNotes } from "./cues";
import { INSTRUMENTS } from "./instruments";
import { SCORES } from "./scores";
import { chords, line, midi, pc, random, review, voiceLead } from "./theory";

const ages = SCORES.map((score, age) => ({ age, id: score.id, score }));

function everyPhrase(age: number, seeds = 3): Phrase[] {
  const out: Phrase[] = [];
  for (let seed = 0; seed < seeds; seed++)
    for (const kind of ["theme", "second", "interlude"] as const)
      ENSEMBLES[age][kind].forEach((_, treatment) => {
        for (const index of kind === "interlude" ? [0, 1] : [0])
          out.push(
            compose(
              { age, kind, treatment, index, mood: "calm" },
              random(seed),
            ),
          );
      });
  for (const kind of ["rest", "bridge"] as Kind[])
    out.push(compose({ age, kind, treatment: 0, mood: "war" }, random(1)));
  return out;
}

const pitched = (name: string) =>
  INSTRUMENTS[name].pitched !== false && name !== "heart";

describe.each(ages)("$id", ({ age, score }) => {
  const bar = score.beatsPerBar;
  const degree = (midi: number) => pc(midi - score.tonic);
  const theme = line(score.theme.melody, bar);

  it("opens both halves of the theme with its head, 1-2-5", () => {
    const heads = [
      theme.slice(0, 3),
      theme
        .filter((n) => n.at >= theme[theme.length - 1].at / 2 - bar)
        .slice(0, 12),
    ];
    expect(heads[0].map((n) => degree(n.midi))).toEqual([0, 2, 7]);
    expect(heads[1].map((n) => degree(n.midi)).join(" ")).toContain("0 2 7");
  });

  it("closes the theme on the tonic, over the tonic in the bass", () => {
    const bass = line(score.theme.bass, bar);
    const harmony = chords(score.theme.harmony, bar);
    expect(degree(theme[theme.length - 1].midi)).toBe(0);
    expect(degree(bass[bass.length - 1].midi)).toBe(0);
    expect(degree(harmony[harmony.length - 1].root)).toBe(0);
  });

  it("writes parts that neither cross nor move in parallel fifths or octaves", () => {
    for (const section of [score.theme, score.second]) {
      const inner = [section.tenor, section.alto, section.counter];
      const parts = [section.bass, ...inner, section.melody]
        .filter((s) => s !== undefined)
        .map((s) => line(s, bar));
      expect(review(parts)).toEqual([]);
    }
  });

  it("keeps every core note in range, and written, in the mode or in the chord", () => {
    // The scores' own accidentals are meant; ornaments must earn theirs.
    const source = JSON.stringify([
      score.theme,
      score.second,
      score.interludes,
    ]);
    const written = new Set(
      (source.match(/[A-G][#b]?\d(?=[:+ "])/g) ?? []).map((n) => pc(midi(n))),
    );
    const strays: string[] = [];
    for (const phrase of everyPhrase(age))
      for (const n of phrase.notes) {
        const known = INSTRUMENTS[n.instrument] !== undefined;
        const inside =
          n.at < phrase.beats + 0.05 && n.midi >= 31 && n.midi <= 98;
        if (!known || !inside)
          strays.push(`${phrase.name} ${JSON.stringify(n)}`);
        if (!known || !pitched(n.instrument)) continue;
        if (n.layer !== "core") continue;
        const heard = phrase.harmony
          .filter((c) => c.at < n.at + n.dur && c.at + c.dur > n.at - 0.05)
          .flatMap((c) => [...modeOver(score.scale, c), ...c.tones, c.bass]);
        const fits = written.has(pc(n.midi)) || heard.includes(pc(n.midi));
        if (!fits) strays.push(`${phrase.name} ${n.instrument} ${n.midi}`);
      }
    expect(strays).toEqual([]);
  });

  it("moves time forward, and ends phrases where it says", () => {
    for (const phrase of everyPhrase(age, 1)) {
      let last = -1;
      for (let beat = 0; beat <= phrase.beats; beat += 0.25) {
        expect(phrase.time(beat)).toBeGreaterThan(last);
        last = phrase.time(beat);
      }
      expect(phrase.cuts[phrase.cuts.length - 1]).toBe(phrase.beats);
    }
  });

  it("composes the same from the same seed, and otherwise not", () => {
    const play = (seed: number) => {
      const composer = new Composer(seed);
      return Array.from({ length: 12 }, () => composer.next(age, "calm")).map(
        (p) => [p.name, p.notes],
      );
    };
    expect(play(4)).toEqual(play(4));
    expect(play(4)).not.toEqual(play(5));
  });

  it("rests often, and never dresses the same music alike twice running", () => {
    const composer = new Composer(9);
    const names = Array.from(
      { length: 48 },
      () => composer.next(age, "calm").name,
    );
    expect(names[0]).toBe("theme 0");
    expect(names.filter((n) => n === "rest").length).toBeGreaterThan(14);
    for (const kind of ["theme", "second"]) {
      const own = names.filter((n) => n.startsWith(kind));
      own.forEach((n, i) => i > 0 && expect(n).not.toBe(own[i - 1]));
    }
  });
});

describe("harmony", () => {
  it("prepares the Renaissance suspensions and resolves them down by step", () => {
    const { theme } = SCORES.find((s) => s.id === "renaissance")!;
    const alto = line(theme.alto!, 4);
    const bass = line(theme.bass, 4);
    // [beat, interval over the bass]: a ninth in bar 2, a fourth in bar 7.
    for (const [beat, interval] of [
      [4, 2],
      [26, 5],
    ]) {
      const held = alto.find((n) => n.at < beat && n.at + n.dur > beat)!;
      const under = bass.find((n) => n.at <= beat && n.at + n.dur > beat)!;
      expect(pc(held.midi - under.midi)).toBe(interval);
      const next = alto[alto.indexOf(held) + 1];
      expect(held.midi - next.midi).toBeGreaterThanOrEqual(1);
      expect(held.midi - next.midi).toBeLessThanOrEqual(2);
    }
  });

  it("voices every bridge and slow progression without parallels", () => {
    for (const { score } of ages.filter(({ id }) =>
      ["space", "modern"].includes(id),
    ))
      for (const section of [score.theme, score.second, ...score.interludes]) {
        if (section.grips) continue;
        const bass = line(section.bass, score.beatsPerBar);
        const melody =
          "melody" in section
            ? line(section.melody as string, score.beatsPerBar)
            : [];
        const voiced = voiceLead(
          chords(section.harmony, score.beatsPerBar),
          bass,
          melody,
          { low: 48 },
        );
        const parts = [0, 1, 2, 3].map((v) =>
          voiced.map(({ at, dur, voices }) => ({ at, dur, midi: voices[v] })),
        );
        expect(review(parts)).toEqual([]);
      }
  });
});

describe("cues", () => {
  it("are all distinct, and interface sounds are over in 150 ms", () => {
    const seen = new Set<string>();
    for (const name of CUE_NAMES) {
      const cue = cueNotes(name, 3);
      seen.add(JSON.stringify(cue.notes));
      const end = Math.max(...cue.notes.map((n) => n.at + n.dur));
      expect(end).toBeLessThan(cue.instant ? 0.15 : 5);
      for (const n of cue.notes)
        expect(INSTRUMENTS[n.instrument], n.instrument).toBeDefined();
    }
    expect(seen.size).toBe(CUE_NAMES.length);
  });
});
