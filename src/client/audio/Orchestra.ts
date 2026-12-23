import { Bank } from "./Bank";
import { INSTRUMENTS, type Instrument, type Tone } from "./instruments";
import { hz, random } from "./theory";

const MOST_VOICES = 96;

/** Once a block is plenty for vibrato and filters, and far cheaper. */
function coarse<T extends OscillatorNode | BiquadFilterNode>(node: T): T {
  node.frequency.automationRate = "k-rate";
  node.detune.automationRate = "k-rate";
  if ("Q" in node) node.Q.automationRate = node.gain.automationRate = "k-rate";
  return node;
}

interface Strip {
  input: GainNode;
  nodes: AudioNode[];
  out: GainNode;
  last: number;
  previous?: { midi: number; end: number };
}

/** A pair of buses, dry and to the hall, that always move together. */
export class Bus {
  readonly dry: GainNode;
  readonly wet: GainNode;

  constructor(context: BaseAudioContext, to?: Bus, level = 1) {
    this.dry = context.createGain();
    this.wet = context.createGain();
    this.dry.gain.value = this.wet.gain.value = level;
    if (to) {
      this.dry.connect(to.dry);
      this.wet.connect(to.wet);
    }
  }

  glide(level: number, at: number, seconds: number, clear = true) {
    for (const { gain } of [this.dry, this.wet]) {
      if (clear) gain.cancelScheduledValues(at);
      gain.setTargetAtTime(level, at, seconds / 3);
    }
  }

  disconnect() {
    this.dry.disconnect();
    this.wet.disconnect();
  }
}

/** Plays notes: owns the pitch buffers, waves, channel strips and voices. */
export class Orchestra {
  private readonly bank: Bank;
  private readonly waves = new Map<string, PeriodicWave>();
  private readonly strips = new Map<Bus, Map<string, Strip>>();
  private readonly ends: number[] = [];
  private readonly rng = random(5);
  private breath: AudioBuffer | undefined;

  constructor(
    private readonly context: BaseAudioContext,
    /** Renders buffers in a worker; an offline render does without. */
    background = false,
  ) {
    this.bank = new Bank(context, background);
  }

  /** Voices sounding at a time. */
  voices(at: number): number {
    return this.ends.reduce((n, end) => n + (end > at ? 1 : 0), 0);
  }

  play(
    bus: Bus,
    name: string,
    at: number,
    dur: number,
    midi: number,
    velocity: number,
    level = 1,
  ) {
    const instrument = INSTRUMENTS[name];
    if (!instrument) throw new Error(`No such instrument: ${name}`);
    for (let i = this.ends.length - 1; i >= 0; i--)
      if (this.ends[i] < this.context.currentTime) this.ends.splice(i, 1);
    if (this.voices(at) >= MOST_VOICES) return;
    const strip = this.strip(bus, name, instrument, at);
    const end = instrument.sample
      ? this.strike(strip, name, instrument, at, dur, midi, velocity, level)
      : this.sing(
          strip,
          name,
          instrument,
          instrument.tone!,
          at,
          dur,
          midi,
          velocity,
          level,
        );
    strip.last = Math.max(strip.last, end);
    this.ends.push(end);
  }

  /** Readies a pitch ahead of need; true if that took some work here. */
  prepare(name: string, midi: number): boolean {
    return this.bank.prepare(name, midi);
  }

  /** Fades every strip of a bus away; later notes get fresh ones. */
  retire(bus: Bus, at: number, seconds: number) {
    for (const strip of this.strips.get(bus)?.values() ?? []) {
      strip.out.gain.setTargetAtTime(0, at, seconds / 4);
      strip.last = Math.max(strip.last, at + seconds * 2);
      this.retired.push(strip);
    }
    this.strips.get(bus)?.clear();
  }

  private retired: Strip[] = [];

  /** Lets go of strips and buffers nothing has used for a while. */
  tidy(now: number) {
    for (const strips of this.strips.values())
      for (const [name, strip] of strips)
        if (strip.last < now - 15) {
          strip.nodes.forEach((n) => n.disconnect());
          strips.delete(name);
        }
    this.retired = this.retired.filter((strip) => {
      if (strip.last > now) return true;
      strip.nodes.forEach((n) => n.disconnect());
      return false;
    });
    this.bank.tidy(now);
  }

  dispose() {
    this.bank.dispose();
  }

  private strip(
    bus: Bus,
    name: string,
    instrument: Instrument,
    at: number,
  ): Strip {
    let strips = this.strips.get(bus);
    if (!strips) this.strips.set(bus, (strips = new Map()));
    const known = strips.get(name);
    if (known) return known;
    const { context } = this;
    const input = context.createGain();
    const pan = context.createStereoPanner();
    const out = context.createGain();
    const send = context.createGain();
    input.gain.value = instrument.gain;
    pan.pan.value = instrument.pan;
    send.gain.value = instrument.send;
    input.connect(pan).connect(out);
    out.connect(bus.dry);
    out.connect(send).connect(bus.wet);
    const nodes: AudioNode[] = [input, pan, out, send];
    if (instrument.echo) {
      const delay = context.createDelay(1);
      const back = context.createGain();
      const dull = coarse(context.createBiquadFilter());
      const side = context.createStereoPanner();
      delay.delayTime.value = instrument.echo;
      back.gain.value = 0.48;
      dull.type = "lowpass";
      dull.frequency.value = 1800;
      side.pan.value = 0.5;
      input.connect(delay);
      delay.connect(dull).connect(back).connect(delay);
      back.connect(side).connect(out);
      nodes.push(delay, back, dull, side);
    }
    const strip: Strip = { input, nodes, out, last: at };
    strips.set(name, strip);
    return strip;
  }

  private strike(
    strip: Strip,
    name: string,
    instrument: Instrument,
    at: number,
    dur: number,
    midi: number,
    velocity: number,
    trim: number,
  ): number {
    const { context } = this;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = this.bank.get(name, midi, at);
    source.detune.value = (this.rng() - 0.5) * 5;
    gain.gain.value = trim * velocity ** 1.4;
    const nodes: AudioNode[] = [source, gain];
    if (instrument.cutoff) {
      const filter = coarse(context.createBiquadFilter());
      filter.type = "lowpass";
      filter.Q.value = 0.3;
      filter.frequency.value = instrument.cutoff * (0.25 + 0.95 * velocity);
      source.connect(filter).connect(gain);
      nodes.push(filter);
    } else source.connect(gain);
    gain.connect(strip.input);
    let end = at + source.buffer.duration;
    if (instrument.damp && at + dur + instrument.damp * 1.6 < end) {
      gain.gain.setTargetAtTime(0, at + dur, instrument.damp / 5);
      end = at + dur + instrument.damp * 1.6;
    }
    source.start(at);
    source.stop(end);
    source.onended = () => nodes.forEach((n) => n.disconnect());
    return end;
  }

  private sing(
    strip: Strip,
    name: string,
    instrument: Instrument,
    tone: Tone,
    at: number,
    dur: number,
    midi: number,
    velocity: number,
    trim: number,
  ): number {
    const { context } = this;
    const f = hz(midi);
    const level = trim * velocity ** 1.3;
    const attack = Math.min(tone.attack * (1.25 - 0.4 * velocity), dur * 0.6);
    const release = Math.min(tone.release, 0.08 + dur * 1.2);
    const off = at + dur;
    const end = off + release * 1.6;
    const swell = tone.swell ?? 0;
    const env = context.createGain();
    const g = env.gain;
    g.setValueAtTime(0, at);
    g.linearRampToValueAtTime(level * (1 - swell * 0.45), at + attack);
    g.linearRampToValueAtTime(level, at + attack + (dur - attack) * 0.45);
    g.linearRampToValueAtTime(level * (1 - swell * 0.3), off);
    g.setTargetAtTime(0, off, release / 5);

    const nodes: AudioNode[] = [env];
    const sources: AudioScheduledSourceNode[] = [];
    let into: AudioNode = env;
    if (tone.cutoff) {
      const filter = coarse(context.createBiquadFilter());
      filter.type = "lowpass";
      filter.Q.value = 0.5;
      const open = Math.min(9000, tone.cutoff * (0.5 + velocity) + f * 0.6);
      filter.frequency.setValueAtTime(open * 0.6, at);
      filter.frequency.linearRampToValueAtTime(open, at + attack * 1.4);
      filter.connect(env);
      into = filter;
      nodes.push(filter);
    }

    let tremble: GainNode | undefined;
    if (tone.vibrato && dur > tone.vibrato.delay + 0.2) {
      const { rate, cents, delay } = tone.vibrato;
      const lfo = coarse(context.createOscillator());
      tremble = context.createGain();
      lfo.frequency.value = rate * (0.94 + 0.12 * this.rng());
      tremble.gain.setValueAtTime(0, at + delay * 0.6);
      tremble.gain.linearRampToValueAtTime(cents, at + delay + 0.6);
      lfo.connect(tremble);
      nodes.push(lfo, tremble);
      sources.push(lfo);
    }

    const detune = tone.detune ?? [0];
    let merger: ChannelMergerNode | undefined;
    if (tone.wide) {
      merger = context.createChannelMerger(2);
      merger.connect(into);
      nodes.push(merger);
    }
    const slideFrom =
      tone.glide && strip.previous && Math.abs(strip.previous.end - at) < 0.15
        ? hz(strip.previous.midi)
        : undefined;
    const wave = this.wave(name, tone, midi);
    detune.forEach((cents, i) => {
      const osc = coarse(context.createOscillator());
      osc.setPeriodicWave(wave);
      osc.detune.value = cents + (this.rng() - 0.5) * 2;
      if (slideFrom) {
        osc.frequency.setValueAtTime(slideFrom, at);
        osc.frequency.exponentialRampToValueAtTime(f, at + tone.glide!);
      } else osc.frequency.value = f;
      tremble?.connect(osc.detune);
      if (merger && i < 2) osc.connect(merger, 0, i);
      else osc.connect(into);
      nodes.push(osc);
      sources.push(osc);
    });
    strip.previous = { midi, end: off };

    if (tone.breath) {
      const air = context.createBufferSource();
      air.buffer = this.air();
      air.loop = true;
      const color = coarse(context.createBiquadFilter());
      color.type = "bandpass";
      color.frequency.value = Math.min(6000, f * tone.breath.ratio);
      color.Q.value = 1.2;
      const amount = context.createGain();
      amount.gain.setValueAtTime(tone.breath.level * 2.2, at);
      amount.gain.linearRampToValueAtTime(tone.breath.level, at + attack * 2);
      air.connect(color).connect(amount).connect(into);
      nodes.push(air, color, amount);
      sources.push(air);
    }

    env.connect(strip.input);
    for (const source of sources) {
      // Whole samples: a fractional loop point costs an interpolation.
      if ("loop" in source)
        (source as AudioBufferSourceNode).start(
          at,
          Math.round(this.rng() * 16) / 16,
        );
      else source.start(at);
      source.stop(end);
    }
    sources[0].onended = () => nodes.forEach((n) => n.disconnect());
    return end;
  }

  private wave(name: string, tone: Tone, midi: number): PeriodicWave {
    const key = `${name} ${midi}`;
    let wave = this.waves.get(key);
    if (!wave) {
      const f = hz(midi);
      const count = Math.max(2, Math.min(40, Math.floor(9000 / f)));
      const imag = new Float32Array(count + 1);
      let energy = 0;
      for (let n = 1; n <= count; n++) {
        const amount = tone.spectrum(f * n, n);
        energy += amount * amount;
        imag[n] = amount * (n % 4 < 2 ? 1 : -1);
      }
      const share = (tone.wide ? 1.2 : 1) / Math.sqrt(tone.detune?.length ?? 1);
      const scale = (0.2 * share) / Math.sqrt(energy);
      wave = this.context.createPeriodicWave(
        new Float32Array(count + 1),
        imag.map((x) => x * scale),
        { disableNormalization: true },
      );
      this.waves.set(key, wave);
    }
    return wave;
  }

  private air(): AudioBuffer {
    if (!this.breath) {
      const rate = this.context.sampleRate;
      const rng = random(3);
      this.breath = this.context.createBuffer(1, rate * 2, rate);
      const data = this.breath.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = rng() * 2 - 1;
    }
    return this.breath;
  }
}
