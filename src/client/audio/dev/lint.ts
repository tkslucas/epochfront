import { SCORES } from "../scores";
import { chords, line, noteName, pc, review, voiceLead } from "../theory";

for (const score of SCORES) {
  const bar = score.beatsPerBar;
  const progressions = [
    ["theme", score.theme],
    ["second", score.second],
    ...score.interludes.map((s, i) => [`interlude ${i}`, { ...s, melody: "" }]),
  ] as [string, any][];
  for (const [name, s] of progressions) {
    console.log(`\n== ${score.id} ${name}`);
    const melody = s.melody ? line(s.melody, bar) : [];
    const bass = line(s.bass, bar);
    const harmony = chords(s.harmony, bar);
    const say = (label: string, list: { at: number; what: string }[]) =>
      list.forEach((f) =>
        console.log(
          `  ${label} bar ${Math.floor(f.at / bar) + 1} beat ${(f.at % bar) + 1}: ${f.what}`,
        ),
      );
    if (s.alto) {
      const parts = [bass, line(s.tenor, bar), line(s.alto, bar), melody];
      say("satb", review(parts));
    } else if (melody.length) say("outer", review([bass, melody]));
    if (s.counter) say("counter", review([bass, line(s.counter, bar), melody]));
    if (s.grips) {
      const grips = s.grips.split("|").flatMap((b: string, i: number) => {
        let at = i * bar;
        return b
          .trim()
          .split(/\s+/)
          .map((g) => {
            const [n, d] = g.split(":");
            const out = { at, dur: Number(d ?? bar), notes: n.split("+") };
            at += out.dur;
            return out;
          });
      });
      if (grips.length !== harmony.length)
        console.log("  GRIP COUNT", grips.length, harmony.length);
      grips.forEach((g: any, i: number) => {
        if (Math.abs(g.at - harmony[i]?.at) > 0.01)
          console.log("  GRIP TIME", g, harmony[i]);
      });
    } else {
      const v = voiceLead(harmony, bass, melody, { low: 48 });
      console.log(
        "  " +
          v
            .map((c) => `${c.symbol}[${c.voices.map(noteName).join(" ")}]`)
            .join(" "),
      );
      say(
        "voiced",
        review(
          [0, 1, 2, 3].map((i) =>
            v.map((c) => ({ at: c.at, dur: c.dur, midi: c.voices[i] })),
          ),
        ),
      );
    }
    // Melody notes off the chord on a strong beat that don't leave by step.
    melody.forEach((n, i) => {
      const chord = harmony.find((c) => c.at <= n.at && c.at + c.dur > n.at)!;
      if (chord.tones.includes(pc(n.midi)) || pc(n.midi) === chord.bass) return;
      const next = melody[i + 1];
      const step = next ? Math.abs(next.midi - n.midi) : 99;
      if (n.dur >= 1 || step > 2)
        console.log(
          `  nct bar ${Math.floor(n.at / bar) + 1} beat ${(n.at % bar) + 1}: ${noteName(n.midi)}:${n.dur} over ${chord.symbol} then ${next ? noteName(next.midi) : "-"}`,
        );
    });
  }
}
