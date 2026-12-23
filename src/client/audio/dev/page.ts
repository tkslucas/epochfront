import { Conductor } from "../Conductor";
import { INSTRUMENTS } from "../instruments";
import { Bus, Orchestra } from "../Orchestra";
import { hall } from "../samples";

const RATE = 48000;

export interface Job {
  name: string;
  seconds: number;
  seed?: number;
  /** [seconds, method, argument], run as a page would. */
  steps: [number, string, ...unknown[]][];
  /** Seconds between which the page is frozen. */
  frozen?: [number, number];
}

function encode(buffer: AudioBuffer): string {
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const data = new Float32Array(l.length * 2);
  for (let i = 0; i < l.length; i++) {
    data[2 * i] = l[i];
    data[2 * i + 1] = r[i];
  }
  const bytes = new Uint8Array(data.buffer);
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768)
    text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

async function render(job: Job) {
  const context = new OfflineAudioContext(2, job.seconds * RATE, RATE);
  const conductor = new Conductor(context, job.seed ?? 7);
  const tick = 0.11;
  let longest = 0;
  const pending = [...job.steps];
  const run = () => {
    const from = performance.now();
    while (pending.length > 0 && pending[0][0] <= context.currentTime + 1e-3) {
      const [, method, ...args] = pending.shift()!;
      (conductor as any)[method](...args);
    }
    conductor.advance(0.45);
    if (context.currentTime > 0)
      longest = Math.max(longest, performance.now() - from);
  };
  run();
  const [from, to] = job.frozen ?? [Infinity, Infinity];
  for (
    let t = tick;
    t < job.seconds - 0.01;
    t += t > from && t < to ? to - t : tick
  )
    void context.suspend(t).then(() => {
      run();
      void context.resume();
    });
  return { audio: encode(await context.startRendering()), longest };
}

/** Fastest of several short renders, in % of a core: least disturbed. */
async function cost(
  work: { age?: number; mood?: string; instrument?: string },
  repeats: number,
) {
  const seconds = 12;
  let best = Infinity;
  let script = Infinity;
  for (let i = 0; i < repeats; i++) {
    let own = 0;
    const context = new OfflineAudioContext(2, seconds * RATE, RATE);
    if (work.instrument) {
      const bus = new Bus(context);
      bus.dry.connect(context.destination);
      const orchestra = new Orchestra(context);
      for (let t = 0; t < seconds; t += 2)
        for (const p of [50, 57, 62, 66])
          orchestra.play(bus, work.instrument, t, 1.8, p, 0.5);
    } else {
      const conductor = new Conductor(context, 7);
      if (work.mood) conductor.setMood(work.mood as any);
      if (work.age !== undefined) conductor.start(work.age);
      for (let t = 0.4; t < seconds; t += 0.4)
        void context.suspend(t).then(() => {
          const start = performance.now();
          conductor.advance(0.8);
          own += performance.now() - start;
          void context.resume();
        });
      conductor.advance(0.8);
    }
    const from = performance.now();
    await context.startRendering();
    best = Math.min(best, performance.now() - from - own);
    script = Math.min(script, own);
  }
  return [best / seconds / 10, script / seconds / 10];
}

/** One instrument alone, dry, at a middling velocity. */
async function solo(name: string, midi: number, velocity: number, dur: number) {
  const context = new OfflineAudioContext(2, RATE * 5, RATE);
  const bus = new Bus(context);
  bus.dry.connect(context.destination);
  const orchestra = new Orchestra(context);
  for (let t = 0; t < 4; t += dur)
    orchestra.play(bus, name, 0.05 + t, dur, midi, velocity);
  return encode(await context.startRendering());
}

Object.assign(window, {
  render,
  solo,
  cost,
  hall,
  instruments: Object.keys(INSTRUMENTS),
});
