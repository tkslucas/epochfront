import { all, type Cleanup, on } from "../../Lifecycle";

/** Plays one file at a time, streamed, and fades it. */
export interface Deck {
  play(url: string): void;
  fadeOut(seconds: number): void;
}

export interface DeckEvents {
  ended(): void;
  failed(): void;
}

/** Moves a level smoothly from wherever it is now. */
export function glide(
  param: AudioParam,
  to: number,
  seconds: number,
  at: number,
): void {
  param.cancelScheduledValues(at);
  param.setTargetAtTime(to, at, seconds / 4);
}

/** A deck on an audio element, whose volume iOS only lets a gain node change. */
export class StreamDeck implements Deck {
  private readonly element = new Audio();
  private readonly gain: GainNode;
  private readonly unlisten: Cleanup;
  private url: string | undefined;
  private awake = true;
  private leaving = false;
  private unlocked = false;
  private letGo: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly context: AudioContext,
    output: AudioNode,
    events: DeckEvents,
  ) {
    this.gain = context.createGain();
    this.gain.gain.value = 0;
    context
      .createMediaElementSource(this.element)
      .connect(this.gain)
      .connect(output);
    this.unlisten = all(
      on(this.element, "ended", () => this.finish(events.ended)),
      on(this.element, "error", () => this.finish(events.failed)),
    );
  }

  play(url: string): void {
    clearTimeout(this.letGo);
    this.url = url;
    this.leaving = false;
    this.gain.gain.cancelScheduledValues(0);
    this.gain.gain.value = 1;
    this.run();
  }

  fadeOut(seconds: number): void {
    if (this.url === undefined || this.leaving) return;
    this.leaving = true;
    glide(this.gain.gain, 0, seconds, this.context.currentTime);
    this.letGo = setTimeout(() => this.release(), seconds * 1000);
  }

  /** Holds still, or goes on. Nothing is fetched while it holds still. */
  setAwake(awake: boolean): void {
    this.awake = awake;
    if (awake) this.run();
    else this.element.pause();
  }

  /** Safari wants each element touched in a gesture before it may play. */
  unlock(): void {
    if (!this.unlocked && this.url === undefined) this.element.load();
    this.unlocked = true;
    this.run();
  }

  dispose(): void {
    this.unlisten();
    this.release();
    this.gain.disconnect();
  }

  private run(): void {
    if (this.url === undefined || !this.awake) return;
    if (this.element.getAttribute("src") !== this.url) {
      this.element.src = this.url;
    }
    // Refused before a gesture, or overtaken by the next file: both are fine.
    if (this.element.paused) void this.element.play().catch(() => {});
  }

  /** Only what still matters is news: not a file let go or fading out. */
  private finish(tell: () => void): void {
    if (this.url === undefined) return;
    const matters = !this.leaving;
    this.release();
    if (matters) tell();
  }

  private release(): void {
    clearTimeout(this.letGo);
    this.url = undefined;
    this.element.pause();
    this.element.removeAttribute("src");
    this.element.load();
  }
}
