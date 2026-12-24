import { glide, StreamDeck } from "./Deck";
import { Jukebox, type Turn } from "./Jukebox";
import type { Piece } from "./pieces";

/** How far the music steps back for a cue. */
const DUCKED = 0.3;
/** Seconds of silence before the players stop. */
const FALL_ASLEEP = 1;

interface Stage {
  context: AudioContext;
  volume: GainNode;
  duck: GainNode;
  decks: readonly [StreamDeck, StreamDeck];
  jukebox: Jukebox;
}

/**
 * The soundtrack. Has no audio context and fetches nothing until `wake` is
 * called from a user gesture; what was asked before then is remembered.
 */
export class Music {
  private stage: Stage | undefined;
  private list: readonly Piece[] | undefined;
  private level = 1;
  private ducked = 0;
  private asleep: ReturnType<typeof setTimeout> | undefined;

  wake(): void {
    this.stage ??= this.build();
    if (this.level === 0) return;
    void this.stage.context.resume().catch(() => {});
    for (const deck of this.stage.decks) deck.unlock();
  }

  turnTo(list: readonly Piece[], turn: Turn): void {
    this.list = list;
    this.stage?.jukebox.turnTo(list, turn);
  }

  /** From 0 to 1. Silent music stops where it is until it is heard again. */
  setLevel(level: number): void {
    if (level === this.level) return;
    const wasSilent = this.level === 0;
    this.level = level;
    if (this.stage === undefined) return;
    const { context, volume } = this.stage;
    glide(volume.gain, level, 0.6, context.currentTime);
    clearTimeout(this.asleep);
    if (level === 0) {
      this.asleep = setTimeout(() => this.setAwake(false), FALL_ASLEEP * 1000);
    } else if (wasSilent) this.setAwake(true);
  }

  /** Steps back for a cue this many seconds long. */
  duck(seconds: number): void {
    if (this.stage === undefined || seconds === 0) return;
    const { context, duck } = this.stage;
    const now = context.currentTime;
    if (now + seconds < this.ducked) return;
    this.ducked = now + seconds;
    glide(duck.gain, DUCKED, 0.3, now);
    duck.gain.setTargetAtTime(1, this.ducked, 0.5);
  }

  dispose(): void {
    clearTimeout(this.asleep);
    if (this.stage === undefined) return;
    const { context, decks, jukebox } = this.stage;
    jukebox.dispose();
    for (const deck of decks) deck.dispose();
    void context.close();
    this.stage = undefined;
  }

  private setAwake(awake: boolean): void {
    if (this.stage === undefined) return;
    const { context, decks } = this.stage;
    void (awake ? context.resume() : context.suspend()).catch(() => {});
    for (const deck of decks) deck.setAwake(awake);
  }

  private build(): Stage {
    const context = new AudioContext({ latencyHint: "playback" });
    const volume = context.createGain();
    const duck = context.createGain();
    volume.gain.value = this.level;
    duck.connect(volume).connect(context.destination);
    const events = {
      ended: () => jukebox.ended(),
      failed: () => jukebox.failed(),
    };
    const decks = [
      new StreamDeck(context, duck, events),
      new StreamDeck(context, duck, events),
    ] as const;
    const jukebox = new Jukebox(decks);
    if (this.level === 0) for (const deck of decks) deck.setAwake(false);
    if (this.list) jukebox.turnTo(this.list, { fade: 0, pause: 2 });
    return { context, volume, duck, decks, jukebox };
  }
}
