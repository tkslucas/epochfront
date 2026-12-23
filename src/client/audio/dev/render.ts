/** Renders to /tmp/epoch-audio: `tsx render.ts calm|moods|cues|solos|cost|journey`. */
import { CUE_NAMES } from "../cues";
import { save, withPage } from "./browser";
import type { Job } from "./page";

const AGES =
  "ancient classical medieval renaissance industrial modern atomic space".split(
    " ",
  );

const what = process.argv[2] ?? "calm";
const only = process.argv[3];

function jobs(): Job[] {
  if (what === "calm")
    return AGES.map((a, i) => ({
      name: `calm-${i}-${a}`,
      seconds: 70,
      steps: [[0, "start", i]],
    }));
  if (what === "moods")
    return AGES.flatMap((a, i) =>
      ["tense", "war", "golden"].map((m): Job => ({
        name: `${m}-${i}-${a}`,
        seconds: 30,
        steps: [
          [0, "setMood", m],
          [0, "start", i],
        ],
      })),
    );
  if (what === "cues")
    return CUE_NAMES.map((c) => ({
      name: `cue-${c}`,
      seconds: 6,
      steps: c === "age" ? [[0, "cue", "age"]] : [[0, "cue", c]],
    }));
  return [
    {
      name: "frozen",
      seconds: 40,
      frozen: [12, 24],
      steps: [
        [0, "setMood", "war"],
        [0, "start", 4],
      ],
    },
    {
      name: "journey",
      seconds: 200,
      steps: [
        [0, "start", 0],
        ...AGES.slice(1).flatMap((_, i): Job["steps"] => [
          [(i + 1) * 24, "setAge", i + 1],
          ...(i % 2 ? ([[(i + 1) * 24, "cue", "age"]] as Job["steps"]) : []),
        ]),
        [30, "setMood", "war"],
        [44, "setMood", "calm"],
      ],
    },
  ].map(
    (j) =>
      ({
        ...j,
        steps: (j.steps as Job["steps"]).sort((a, b) => a[0] - b[0]),
      }) as Job,
  );
}

await withPage(async (page) => {
  if (what === "cost") {
    const works: any[] = [
      ...["lute", "flute", "viol", "strings", "analog", "theremin"].map(
        (instrument) => ({ instrument }),
      ),
      ...AGES.map((_, age) => ({ age })),
      ...["tense", "war", "golden"].map((mood) => ({ age: 4, mood })),
    ].filter((w) => !only || JSON.stringify(w).includes(only));
    const cost = (w: any) =>
      page.evaluate(([x]) => (window as any).cost(x, 5), [w]);
    // The empty hall before and after shows how busy the machine is.
    for (const work of works) {
      const before = await cost({});
      const own = await cost(work);
      const after = await cost({});
      console.log(
        JSON.stringify(work),
        "audio",
        own[0].toFixed(2),
        "script",
        own[1].toFixed(2),
        "empty",
        before[0].toFixed(2),
        after[0].toFixed(2),
      );
    }
    return;
  }
  if (what === "solos") {
    const names: string[] = await page.evaluate(
      () => (window as any).instruments,
    );
    for (const name of names) {
      const low =
        /Low|upright|cello|sub|sequencer|trombone|horn|sackbut|salpinx|timpani|drone|Drone|tremor/i.test(
          name,
        );
      const audio: string = await page.evaluate(
        ([n, m]) => (window as any).solo(n, m, 0.6, 0.8),
        [name, low ? 50 : 67] as const,
      );
      save(`solo-${name}`, audio);
    }
    return;
  }
  const waiting = jobs().filter((j) => !only || j.name.includes(only));
  const slowest: Record<string, string> = {};
  const others = await Promise.all(
    [1, 2, 3].map(() => page.context().newPage()),
  );
  await Promise.all(
    [page, ...others].map(async (tab) => {
      if (tab !== page) await tab.goto(page.url());
      await tab.waitForFunction(() => "render" in window);
      for (let job = waiting.shift(); job; job = waiting.shift()) {
        const { audio, longest } = await tab.evaluate(
          (j) => (window as any).render(j),
          job as any,
        );
        save(job.name, audio);
        slowest[job.name] = longest.toFixed(1);
      }
    }),
  );
  console.log("longest tick, ms:", JSON.stringify(slowest));
});
