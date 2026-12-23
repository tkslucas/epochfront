/** Writes each age's composed phrases as JSON for the piano roll. */
import { writeFileSync } from "node:fs";
import { compose, ENSEMBLES, type Kind } from "../Composer";
import { SCORES } from "../scores";
import { random } from "../theory";

const out = SCORES.map((score, age) => {
  const plan: [Kind, number, number][] = [
    ...ENSEMBLES[age].theme.map((_, i): [Kind, number, number] => [
      "theme",
      i,
      0,
    ]),
    ...ENSEMBLES[age].second.map((_, i): [Kind, number, number] => [
      "second",
      i,
      0,
    ]),
    ["interlude", 0, 0],
    ["interlude", 1, 1],
    ["bridge", 0, 0],
  ];
  return {
    id: score.id,
    mode: score.mode,
    phrases: plan.map(([kind, treatment, index]) => {
      const p = compose(
        { age, kind, treatment, index, mood: "calm" },
        random(age * 31 + treatment),
      );
      return {
        ...p,
        name: kind === "interlude" ? `interlude ${index}` : p.name,
      };
    }),
  };
});
writeFileSync("/tmp/epoch-audio/roll.json", JSON.stringify(out));
