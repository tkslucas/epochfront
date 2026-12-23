/** Runs the real Score in a real page: gesture, worker, timers, hidden tab. */
import { withPage } from "./browser";

await withPage(async (page) => {
  const made = await page.evaluate(`(async () => {
    const { Score } = await import("/@fs${import.meta.dirname}/../index.ts");
    let contexts = 0;
    const Real = window.AudioContext;
    window.AudioContext = class extends Real { constructor(o) { super(o); contexts++; } };
    const score = new Score();
    score.start(2); score.setMood("golden"); score.cue("tech"); score.setVolume("music", 0.8);
    window.score = score;
    document.body.innerHTML = '<button style="width:200px;height:80px">play</button>';
    document.querySelector("button").onclick = () => void score.resume();
    return contexts;
  })()`);
  console.log("contexts before a gesture:", made);
  await page.click("button");
  const look = () =>
    page.evaluate(`(() => {
      const { context, conductor: c } = window.score;
      const bank = c.orchestra.bank;
      return { state: context.state, time: +context.currentTime.toFixed(1), age: c.age,
        phrase: c.playing?.phrase.name, note: c.playing?.next, voices: c.orchestra.voices(context.currentTime),
        ready: bank.buffers.size, asked: bank.asked.size, worker: !!bank.worker };
    })()`);
  for (const act of [
    "",
    "",
    "score.cue('age'); score.setAge(3)",
    "score.cue('wonder_built')",
    "score.setMood('war')",
    "for (const t = Date.now(); Date.now() - t < 3000;);",
    "",
    "score.stop(1)",
    "",
  ]) {
    if (act) await page.evaluate(act);
    await page.waitForTimeout(2500);
    console.log(act || "...", JSON.stringify(await look()));
  }
  await page.evaluate("score.dispose()");
});
