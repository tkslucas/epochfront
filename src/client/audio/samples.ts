import { hz, random } from "./theory";

/** Struck and plucked sounds, rendered once per pitch in plain arithmetic. */
export type Render = (rate: number, midi: number) => Float32Array<ArrayBuffer>;

const TAU = Math.PI * 2;

function finish(
  out: Float32Array<ArrayBuffer>,
  rate: number,
  level = 0.16,
  soften = 0.0006,
): Float32Array<ArrayBuffer> {
  const n = out.length;
  // Blocks DC, below about 20 Hz.
  const keep = Math.exp((-TAU * 20) / rate);
  let before = 0;
  let after = 0;
  for (let i = 0; i < n; i++) {
    const x = out[i];
    after = x - before + keep * after;
    before = x;
    out[i] = after;
  }
  const window = Math.min(n, Math.floor(rate * 0.35));
  let energy = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    if (i < window) energy += out[i] * out[i];
    peak = Math.max(peak, Math.abs(out[i]));
  }
  const gain = Math.min(
    level / Math.sqrt(energy / window + 1e-12),
    0.95 / (peak + 1e-9),
  );
  const fade = Math.min(n, Math.floor(rate * 0.12));
  const rise = Math.floor(rate * soften);
  for (let i = 0; i < n; i++) {
    let g = gain;
    if (i < rise) g *= i / rise;
    if (i > n - fade) g *= (n - i) / fade;
    out[i] *= g;
  }
  return out;
}

/** Adds the ringing of a wooden body: [frequency, seconds, amount]. */
function body(
  out: Float32Array,
  rate: number,
  modes: [number, number, number][],
) {
  const dry = out.slice();
  for (const [f, t, amount] of modes) {
    const r = Math.exp(-6.9 / (t * rate));
    const c = 2 * r * Math.cos((TAU * f) / rate);
    const g = amount * (1 - r) * 2;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < out.length; i++) {
      const y = g * dry[i] + c * y1 - r * r * y2;
      y2 = y1;
      y1 = y;
      out[i] += y;
    }
  }
}

export interface String {
  /** Seconds to fall 60 dB at A3; lower strings ring longer. */
  ring: number;
  /** 0 dark, 1 bright. */
  bright: number;
  /** Where the string is plucked, as a fraction of its length. */
  pluck: number;
  /** Cents between the two strings of a course; 0 for a single string. */
  course?: number;
  modes?: [number, number, number][];
  level?: number;
}

/** Karplus-Strong with a pluck-point comb, tuned by an allpass. */
export const string =
  (o: String): Render =>
  (rate, midi) => {
    const f0 = hz(midi);
    const ring = o.ring * Math.min(1.6, Math.max(0.35, (220 / f0) ** 0.55));
    const out = new Float32Array(Math.floor(rate * Math.min(4, ring * 0.8)));
    const strings = o.course ? [-o.course / 2, o.course / 2] : [0];
    strings.forEach((cents, index) => {
      const f = f0 * 2 ** (cents / 1200);
      const damp = 0.5 - 0.42 * o.bright;
      const period = rate / f;
      const size = Math.floor(period - damp - 0.3);
      const part = period - damp - size;
      const tune = (1 - part) / (1 + part);
      const loss = 10 ** (-3 / (f * ring));
      const loop = new Float32Array(size);
      const noise = random(midi * 7 + index);
      const point = Math.max(1, Math.round(size * o.pluck));
      loop[1 % size] += 1;
      loop[(1 + point) % size] -= 1;
      for (let i = 0; i < size; i++) loop[i] += (noise() - 0.5) * 0.12;
      // Two passes of a one-pole: a fingertip is softer than a quill.
      const soft = Math.min(
        0.92,
        Math.exp((-TAU * (500 + 6500 * o.bright ** 1.5 + f)) / rate),
      );
      for (let pass = 0; pass < 2; pass++) {
        let y = 0;
        for (let i = 0; i < size * 2; i++) {
          y = loop[i % size] * (1 - soft) + y * soft;
          if (i >= size) loop[i - size] = y;
        }
      }
      let last = 0;
      let x1 = 0;
      let y1 = 0;
      let k = 0;
      for (let i = 0; i < out.length; i++) {
        const x = loop[k];
        out[i] += x;
        const filtered = loss * ((1 - damp) * x + damp * last);
        last = x;
        const y = tune * (filtered - y1) + x1;
        x1 = filtered;
        y1 = y;
        loop[k] = y;
        k = k + 1 === size ? 0 : k + 1;
      }
    });
    if (o.modes) body(out, rate, o.modes);
    return finish(out, rate, o.level, 0.0016);
  };

export interface Mode {
  ratio: number;
  gain: number;
  seconds: number;
}

/** A sum of decaying sines: bars, bells, skins. */
export const modal =
  (
    modes: (f: number) => Mode[],
    seconds: number,
    level?: number,
    knock = 0,
  ): Render =>
  (rate, midi) => {
    const f = hz(midi);
    const out = new Float32Array(Math.floor(rate * seconds));
    const noise = random(midi);
    for (const { ratio, gain, seconds: t60 } of modes(f)) {
      if (f * ratio > rate * 0.42) continue;
      const w = (TAU * f * ratio) / rate;
      const r = Math.exp(-6.9 / (t60 * rate));
      const c = 2 * r * Math.cos(w);
      let y2 = 0;
      let y1 = gain * Math.sin(w) * r;
      const end = Math.min(out.length, Math.floor(t60 * 1.05 * rate));
      for (let i = 1; i < end; i++) {
        out[i] += y1;
        const y = c * y1 - r * r * y2;
        y2 = y1;
        y1 = y;
      }
    }
    if (knock > 0) {
      let y = 0;
      for (let i = 0; i < rate * 0.02; i++) {
        y += 0.25 * ((noise() - 0.5) * Math.exp(-i / (rate * 0.004)) - y);
        out[i] += y * knock;
      }
    }
    return finish(out, rate, level);
  };

/** Felt hammers: stiff strings struck at an eighth, decaying in two stages. */
export const piano: Render = modal(
  (f) => {
    const modes: Mode[] = [];
    const count = Math.min(24, Math.floor(7000 / f));
    const ring = 7 * (130 / f) ** 0.45;
    for (let n = 1; n <= count; n++) {
      const ratio = n * Math.sqrt(1 + 0.00035 * n * n);
      const strike = Math.abs(Math.sin((n * Math.PI) / 8)) + 0.06;
      const gain = (strike * Math.exp((-n * f) / 1700)) / n ** 0.6;
      const seconds = ring / (1 + 0.32 * (n - 1));
      modes.push({ ratio, gain: gain * 0.72, seconds: seconds * 0.45 });
      if (n < 9)
        modes.push({ ratio: ratio * 1.00035, gain: gain * 0.28, seconds });
    }
    return modes;
  },
  3.6,
  0.15,
  0.5,
);

export interface Drum {
  /** Pitch at rest and how far above it the skin starts, in hertz. */
  low: number;
  bend?: number;
  seconds: number;
  /** Share of noise, its color in hertz and its length. */
  noise: number;
  color: number;
  hiss: number;
  /** Extra skin modes relative to the lowest. */
  overtones?: number[];
  level?: number;
  attack?: number;
}

export const drum =
  (o: Drum): Render =>
  (rate) => {
    const out = new Float32Array(
      Math.floor(rate * Math.max(o.seconds, o.hiss) * 1.1),
    );
    const rng = random(Math.round(o.low * 13 + o.color));
    const ratios = [1, ...(o.overtones ?? [])];
    const phases = ratios.map(() => 0);
    const smooth = Math.exp((-TAU * o.color * 1.6) / rate);
    const rumble = Math.exp((-TAU * o.color * 0.45) / rate);
    let a = 0;
    let b = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      const f = o.low + (o.bend ?? 0) * Math.exp(-t / 0.03);
      let y = 0;
      ratios.forEach((ratio, k) => {
        phases[k] += (TAU * f * ratio) / rate;
        y +=
          (Math.sin(phases[k]) *
            Math.exp((-6.9 * t * (1 + k * 0.7)) / o.seconds)) /
          (1 + k);
      });
      const white = rng() * 2 - 1;
      a = white * (1 - smooth) + a * smooth;
      b = a * (1 - rumble) + b * rumble;
      const rise = o.attack ? Math.min(1, t / o.attack) : 1;
      const hiss = (a - b) * Math.exp((-6.9 * t) / o.hiss) * rise;
      out[i] = y * (1 - o.noise) * (o.low > 0 ? 1 : 0) + hiss * o.noise * 3;
    }
    return finish(out, rate, o.level);
  };

/**
 * A hall: early reflections, then noise that darkens as it dies. It fades out
 * once it's 50 dB down: a reverb costs by its length.
 */
export function hall(rate: number, seconds = 2.1): Float32Array<ArrayBuffer>[] {
  return [11, 29].map((seed) => {
    const rng = random(seed);
    const out = new Float32Array(Math.floor(rate * 1.9));
    let slow = 0;
    let rumble = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      const cutoff = 700 + 6300 * Math.exp(-t * 2.6);
      const k = Math.exp((-TAU * cutoff) / rate);
      slow = (rng() * 2 - 1) * (1 - k) + slow * k;
      rumble += 0.012 * (slow - rumble);
      const onset = t < 0.018 ? 0 : Math.min(1, (t - 0.018) / 0.05);
      const tail = Math.min(1, (1.9 - t) / 0.4);
      out[i] = (slow - rumble) * onset * tail * Math.exp((-6.9 * t) / seconds);
    }
    for (let k = 0; k < 9; k++) {
      const at = Math.floor(rate * (0.011 + 0.052 * rng()));
      out[at] += (rng() < 0.5 ? -1 : 1) * 0.12 * (1 - k / 12);
    }
    let energy = 0;
    for (const x of out) energy += x * x;
    const gain = 1 / Math.sqrt(energy);
    return out.map((x) => x * gain);
  });
}
