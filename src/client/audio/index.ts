import { on, type Cleanup } from "../Lifecycle";
import type { Mood } from "./Composer";
import { Conductor, type Channel } from "./Conductor";
import type { CueName } from "./cues";

export type { CueName, Mood };

const TICK = 110;

/**
 * The soundtrack. Silent, and without an audio context, until `resume` is
 * called from a user gesture; what was asked before then is remembered.
 */
export class Score {
  private context: AudioContext | undefined;
  private readonly ownsContext: boolean;
  private conductor: Conductor | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private unlisten: Cleanup | undefined;
  private age: number | undefined;
  private mood: Mood = "calm";
  private readonly volumes: Record<Channel, number> = { music: 1, cues: 1 };
  private disposed = false;

  constructor(context?: AudioContext) {
    this.context = context;
    this.ownsContext = context === undefined;
  }

  async resume(): Promise<void> {
    if (this.disposed) return;
    this.context ??= new AudioContext({ latencyHint: "interactive" });
    if (this.context.state !== "running") await this.context.resume();
    if (this.disposed || this.conductor) return;
    const seed = Math.floor(Math.random() * 2 ** 31);
    this.conductor = new Conductor(this.context, seed, true);
    for (const channel of ["music", "cues"] as const)
      this.conductor.setVolume(channel, this.volumes[channel]);
    this.conductor.setMood(this.mood);
    if (this.age !== undefined) this.conductor.start(this.age);
    this.timer = setInterval(this.tick, TICK);
    this.unlisten = on(document, "visibilitychange", this.tick);
    this.tick();
  }

  start(age: number): void {
    this.age = age;
    this.conductor?.start(age);
    this.tick();
  }

  setAge(age: number): void {
    if (this.age === undefined) return;
    this.age = age;
    this.conductor?.setAge(age);
  }

  setMood(mood: Mood): void {
    this.mood = mood;
    this.conductor?.setMood(mood);
  }

  cue(name: CueName): void {
    if (this.context?.state === "running") this.conductor?.cue(name);
  }

  setVolume(channel: Channel, value: number): void {
    this.volumes[channel] = value;
    this.conductor?.setVolume(channel, value);
  }

  duck(seconds: number): void {
    this.conductor?.duck(seconds);
  }

  stop(fadeSeconds = 2): void {
    this.age = undefined;
    this.conductor?.stop(fadeSeconds);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    clearInterval(this.timer);
    this.unlisten?.();
    this.conductor?.dispose();
    if (this.ownsContext) void this.context?.close();
  }

  private readonly tick = () => {
    if (this.context?.state !== "running") return;
    // Hidden pages get a timer a second, so look further ahead there.
    this.conductor?.advance(document.hidden ? 2.2 : 0.45);
  };
}
