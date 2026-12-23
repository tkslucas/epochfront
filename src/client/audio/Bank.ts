import { INSTRUMENTS } from "./instruments";

export interface Request {
  key: string;
  instrument: string;
  midi: number;
  rate: number;
}

export interface Reply {
  key: string;
  data: Float32Array<ArrayBuffer>;
}

/** Drums ignore pitch, so one buffer serves them all. */
const keyOf = (instrument: string, midi: number) =>
  INSTRUMENTS[instrument].pitched === false
    ? instrument
    : `${instrument} ${midi}`;

/**
 * Pitch buffers, rendered by a worker well before they're due. What it hasn't
 * finished in time is rendered on the spot.
 */
export class Bank {
  private readonly buffers = new Map<
    string,
    { buffer: AudioBuffer; used: number }
  >();
  private readonly asked = new Set<string>();
  private readonly worker: Worker | undefined;

  constructor(
    private readonly context: BaseAudioContext,
    background: boolean,
  ) {
    if (!background || typeof Worker === "undefined") return;
    try {
      this.worker = new Worker(new URL("./bank.worker.ts", import.meta.url), {
        type: "module",
      });
      this.worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (this.asked.delete(data.key)) this.store(data.key, data.data);
      };
    } catch {
      this.worker = undefined;
    }
  }

  /** Asks for a pitch; true if that cost this thread any work. */
  prepare(instrument: string, midi: number): boolean {
    const sample = INSTRUMENTS[instrument]?.sample;
    if (!sample) return false;
    const key = keyOf(instrument, midi);
    const known = this.buffers.get(key);
    if (known) known.used = this.context.currentTime;
    if (known || this.asked.has(key)) return false;
    if (!this.worker) {
      this.get(instrument, midi, this.context.currentTime);
      return true;
    }
    this.asked.add(key);
    const rate = this.context.sampleRate;
    this.worker.postMessage({ key, instrument, midi, rate } satisfies Request);
    return false;
  }

  get(instrument: string, midi: number, at: number): AudioBuffer {
    const key = keyOf(instrument, midi);
    const entry =
      this.buffers.get(key) ??
      this.store(
        key,
        INSTRUMENTS[instrument].sample!(this.context.sampleRate, midi),
      );
    entry.used = Math.max(entry.used, at);
    return entry.buffer;
  }

  tidy(now: number) {
    for (const [key, entry] of this.buffers)
      if (entry.used < now - 120) this.buffers.delete(key);
  }

  dispose() {
    this.worker?.terminate();
    this.buffers.clear();
  }

  private store(key: string, data: Float32Array<ArrayBuffer>) {
    this.asked.delete(key);
    const buffer = this.context.createBuffer(
      1,
      data.length,
      this.context.sampleRate,
    );
    buffer.copyToChannel(data, 0);
    const entry = { buffer, used: this.context.currentTime };
    this.buffers.set(key, entry);
    return entry;
  }
}
