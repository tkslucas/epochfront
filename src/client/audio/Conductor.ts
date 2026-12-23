import { Composer, type Layer, type Mood, type Phrase } from "./Composer";
import { CUE_NAMES, cueNotes, type CueName } from "./cues";
import { Bus, Orchestra } from "./Orchestra";
import { hall } from "./samples";
import { SCORES } from "./scores";
import { pc } from "./theory";

export type Channel = "music" | "cues";

const LAYERS: Record<Mood, Layer[]> = {
  calm: ["core"],
  tense: ["core", "tense"],
  war: ["core", "tense", "war"],
  golden: ["core", "golden"],
};

interface Playing {
  phrase: Phrase;
  /** Context time of its first beat. */
  origin: number;
  next: number;
  /** Beat where it ends, once another age is waiting. */
  until: number;
}

/** How loud each layer stands once it's in. */
const PRESENCE: Record<Layer, number> = {
  core: 1,
  tense: 0.85,
  war: 0.68,
  golden: 0.95,
};
/** Evens out the ages' loudness, by measurement. */
const LEVELS = [1.05, 1.2, 1.12, 1, 0.98, 1.05, 1.25, 0.8];
/** The music stops adding voices here, which leaves room for cues. */
const MUSIC_VOICES = 52;
const DUCKED = 0.3;
const AGE_CUE = 4.3;

/**
 * Turns phrases and cues into sound a little ahead of the clock. Knows no
 * timers, so an offline render can drive it as a page does.
 */
export class Conductor {
  private readonly orchestra: Orchestra;
  private readonly master: Bus;
  private readonly volumes: Record<Channel, Bus>;
  private readonly music: Bus;
  private readonly layers: Record<Layer, Bus>;
  private readonly layerEnds: Record<Layer, number>;
  private readonly output: AudioNode[];
  private readonly composer: Composer;
  private playing: Playing | undefined;
  private following: Phrase | undefined;
  private age = 0;
  private wanted: number | undefined;
  private mood: Mood = "calm";
  private lastAgeCue = -Infinity;
  /** An age cue waits a tick for the age it announces, to sound in its key. */
  private announcing = false;
  private ducked = 0;
  private lastCues = new Map<CueName, number>();
  private toPrepare: { instrument: string; midi: number }[] = [];
  private tidied = 0;

  constructor(
    private readonly context: BaseAudioContext,
    seed: number,
    background = false,
  ) {
    this.composer = new Composer(seed);
    this.orchestra = new Orchestra(context, background);
    this.master = new Bus(context);

    const reverb = context.createConvolver();
    const impulse = hall(context.sampleRate);
    const buffer = context.createBuffer(
      2,
      impulse[0].length,
      context.sampleRate,
    );
    impulse.forEach((channel, i) => buffer.getChannelData(i).set(channel));
    reverb.normalize = false;
    reverb.buffer = buffer;
    this.master.wet.connect(reverb).connect(this.master.dry);

    // Straight up to 0.6, then bends, so stacked cues can never clip.
    const low = context.createBiquadFilter();
    low.type = "highpass";
    low.frequency.value = 28;
    const half = context.createGain();
    half.gain.value = 0.25;
    const limit = context.createWaveShaper();
    limit.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = (i / 2048 - 1) * 4;
      const size = Math.abs(x);
      const bent =
        size < 0.6 ? size : 0.6 + 0.26 * Math.tanh((size - 0.6) / 0.26);
      return Math.sign(x) * bent;
    });
    this.master.dry
      .connect(low)
      .connect(half)
      .connect(limit)
      .connect(context.destination);
    this.output = [reverb, low, half, limit];

    this.volumes = {
      music: new Bus(context, this.master),
      cues: new Bus(context, this.master),
    };
    this.music = new Bus(context, this.volumes.music);
    this.layers = {
      core: new Bus(context, this.music),
      tense: new Bus(context, this.music, 0),
      war: new Bus(context, this.music, 0),
      golden: new Bus(context, this.music, 0),
    };
    this.layerEnds = { core: Infinity, tense: 0, war: 0, golden: 0 };
    this.readyCues();
  }

  start(age: number) {
    const now = this.context.currentTime;
    this.age = clampAge(age);
    this.wanted = undefined;
    this.orchestra.retire(this.layers.core, now, 0.5);
    this.music.glide(1, now, 0.3);
    this.play(this.composer.next(this.age, this.mood), now + 0.4);
    this.readyCues();
  }

  setAge(age: number) {
    const to = clampAge(age);
    if (to === (this.wanted ?? this.age)) return;
    if (!this.playing) {
      this.age = to;
      return;
    }
    const now = this.context.currentTime;
    if (this.announcing) {
      this.wanted = to;
      this.announce();
      return;
    }
    if (now - this.lastAgeCue < 2) {
      this.turn(to, this.lastAgeCue);
      return;
    }
    if (to === this.age) {
      this.wanted = undefined;
      this.playing.until = this.playing.phrase.beats;
      return;
    }
    this.wanted = to;
    const { phrase, origin, next } = this.playing;
    const reached = Math.max(phrase.notes[next - 1]?.at ?? 0, 0);
    this.playing.until =
      phrase.cuts.find(
        (c) => c > reached + 0.1 && origin + phrase.time(c) > now + 0.4,
      ) ?? phrase.beats;
    this.following = undefined;
  }

  setMood(mood: Mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    const now = this.context.currentTime;
    for (const layer of ["tense", "war", "golden"] as const) {
      const on = LAYERS[mood].includes(layer);
      const was = this.layerEnds[layer] === Infinity;
      if (on === was) continue;
      this.layers[layer].glide(on ? PRESENCE[layer] : 0, now, on ? 2.5 : 4);
      this.layerEnds[layer] = on ? Infinity : now + 6;
    }
    // Tense keeps the foreground clear for what is coming.
    this.layers.core.glide(mood === "tense" ? 0.85 : 1, now, 3);
  }

  cue(name: CueName) {
    const now = this.context.currentTime;
    if (now - (this.lastCues.get(name) ?? -1) < 0.05) return;
    this.lastCues.set(name, now);
    if (name === "age") {
      this.announcing = true;
      if (this.wanted !== undefined) this.announce();
      return;
    }
    const cue = cueNotes(name, this.age);
    const at = now + 0.012;
    this.sound(cue, cue.instant ? at : this.onGrid(at));
  }

  private announce() {
    this.announcing = false;
    this.lastAgeCue = this.context.currentTime + 0.03;
    if (this.wanted !== undefined) this.turn(this.wanted, this.lastAgeCue);
    this.sound(cueNotes("age", this.age), this.lastAgeCue);
  }

  private sound(cue: ReturnType<typeof cueNotes>, at: number) {
    const tonic = this.home(this.age);
    for (const note of cue.notes)
      this.orchestra.play(
        this.volumes.cues,
        note.instrument,
        at + note.at,
        note.dur,
        tonic + note.step,
        note.velocity,
        cue.level,
      );
    if (cue.duck > 0) this.duck(cue.duck);
  }

  setVolume(channel: Channel, value: number) {
    const level = Math.min(1, Math.max(0, value));
    this.volumes[channel].glide(level * level, this.context.currentTime, 0.15);
  }

  duck(seconds: number) {
    const now = this.context.currentTime;
    if (!this.playing || now + seconds < this.ducked) return;
    this.ducked = now + seconds;
    this.music.glide(DUCKED, now, 0.25);
    this.music.glide(1, now + seconds, 1.6, false);
  }

  stop(fadeSeconds = 2) {
    const now = this.context.currentTime;
    this.music.glide(0, now, fadeSeconds);
    for (const bus of Object.values(this.layers))
      this.orchestra.retire(bus, now, fadeSeconds + 0.5);
    this.playing = undefined;
    this.following = undefined;
    this.ducked = 0;
  }

  dispose() {
    this.stop(0.05);
    this.orchestra.dispose();
    this.master.disconnect();
    this.output.forEach((n) => n.disconnect());
  }

  /** Plays everything due before the horizon. Call it often. */
  advance(horizon: number) {
    if (this.announcing) this.announce();
    const now = this.context.currentTime;
    const end = now + horizon;
    let current = this.playing;
    while (current) {
      const { phrase } = current;
      const note = phrase.notes[current.next];
      const beat =
        note && note.at < current.until - 0.03 ? note.at : current.until;
      let at = current.origin + phrase.time(beat);
      // After a stall the music carries on from where it was, without a burst.
      if (at < now - 0.03) {
        current.origin += now + 0.03 - at;
        at = now + 0.03;
      }
      if (at >= end) break;
      if (beat === current.until) {
        current = this.follow(at);
        continue;
      }
      current.next++;
      if (this.layerEnds[note.layer] <= at) continue;
      if (this.orchestra.voices(at) >= MUSIC_VOICES) continue;
      const stop =
        current.origin +
        phrase.time(Math.min(note.at + note.dur, current.until));
      this.orchestra.play(
        this.layers[note.layer],
        note.instrument,
        at,
        Math.max(0.03, stop - at),
        note.midi,
        note.velocity,
        LEVELS[phrase.age],
      );
    }
    this.prepare(now);
  }

  private follow(at: number): Playing {
    if (this.wanted !== undefined) {
      this.age = this.wanted;
      this.wanted = undefined;
      const bridge = this.play(this.composer.bridge(this.age, this.mood), at);
      this.readyCues();
      return bridge;
    }
    const phrase = this.following ?? this.composer.next(this.age, this.mood);
    return this.play(phrase, at);
  }

  /** Cues can't wait, so their sounds are ready for this age and the next. */
  private readyCues() {
    for (const age of [this.age, clampAge(this.age + 1)])
      for (const name of CUE_NAMES)
        for (const { instrument, step } of cueNotes(name, age).notes)
          this.toPrepare.push({ instrument, midi: this.home(age) + step });
  }

  /** The tonic between A3 and G sharp 4, where cues are written. */
  private home(age: number) {
    return 57 + pc(SCORES[age].tonic - 57);
  }

  private play(phrase: Phrase, origin: number): Playing {
    this.following = undefined;
    this.toPrepare = phrase.notes.slice();
    return (this.playing = { phrase, origin, next: 0, until: phrase.beats });
  }

  /** The age cue is itself the bridge: the old music yields to its cadence. */
  private turn(age: number, at: number) {
    this.age = age;
    this.wanted = undefined;
    for (const bus of Object.values(this.layers))
      this.orchestra.retire(bus, at, 1.2);
    this.play(this.composer.next(age, this.mood), at + AGE_CUE);
    this.readyCues();
  }

  private onGrid(at: number): number {
    if (!this.playing) return at;
    const { phrase, origin } = this.playing;
    const step =
      phrase.beatsPerBar === 5 || phrase.beatsPerBar === 6 ? 0.5 : 0.25;
    for (let beat = 0; beat <= phrase.beats; beat += step) {
      const time = origin + phrase.time(beat);
      if (time >= at) return time - at < 0.13 ? time : at;
    }
    return at;
  }

  /** Spreads the rendering of new pitches thinly over the ticks. */
  private prepare(now: number) {
    if (now - this.tidied > 5) {
      this.tidied = now;
      this.orchestra.tidy(now);
    }
    while (this.toPrepare.length > 0) {
      const { instrument, midi } = this.toPrepare.shift()!;
      if (this.orchestra.prepare(instrument, midi)) return;
    }
    if (this.playing && !this.following && this.wanted === undefined) {
      this.following = this.composer.next(this.age, this.mood);
      this.toPrepare = this.following.notes.slice();
      this.readyCues();
    }
  }
}

const clampAge = (age: number) =>
  Math.min(SCORES.length - 1, Math.max(0, Math.floor(age) || 0));
