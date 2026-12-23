import { turn } from "../core/Env";

/** Ticks to either side that a course is averaged over, which rounds its corners. */
const SPAN = 8;
/** Ticks a helmsman looks ahead. */
const AHEAD = 4.5;
/** Ticks remembered of a ship's way. */
const PAST = 64;
/** Tiles a staircase may stray from the straight way it stands for: from end to end, and from its middle. */
const STRAY = 2.7;
const HALF = 2.1;
/** How quickly a guess at a course gives way to the next. */
const EASE = 0.12;
/** Radians a tick a ship can turn at most. */
const RUDDER = 0.38;
/** Tiles off its course at which a ship is put back rather than steered. */
const LOST = 26;
/** The most of a tick that is sailed at once. */
const STEP = 0.34;
/** Points kept of the way sailed, and tiles between them. */
const WAKE = 24;
const APART = 1.5;
const STRETCHES = [6, 9, 13, 18, 24, 32, 42, PAST - 2];

/** A way known in advance: a tile every so many ticks. */
export interface Plan {
  startTick: number;
  ticksPerStep: number;
  path: ArrayLike<number>;
}

interface Point {
  x: number;
  z: number;
}

/** The straight legs over water that a staircase of tiles stands for: step, x, z of each end. */
export function legsOf(path: ArrayLike<number>, width: number, wet: (tile: number) => boolean): Float32Array {
  const last = path.length - 1;
  const legs: number[] = [];
  const put = (i: number): void => {
    legs.push(i, (path[i] % width) + 0.5, Math.floor(path[i] / width) + 0.5);
  };
  const straight = (from: number, to: number): boolean => {
    const x = path[from] % width;
    const z = Math.floor(path[from] / width);
    const vx = ((path[to] % width) - x) / (to - from);
    const vz = (Math.floor(path[to] / width) - z) / (to - from);
    for (let i = from + 1; i < to; i++) {
      const lx = x + vx * (i - from);
      const lz = z + vz * (i - from);
      if (((path[i] % width) - lx) ** 2 + (Math.floor(path[i] / width) - lz) ** 2 > STRAY * STRAY) return false;
      const tile = Math.round(lz) * width + Math.round(lx);
      if (tile !== path[i] && !wet(tile)) return false;
    }
    return true;
  };
  put(0);
  for (let from = 0; from < last; ) {
    let good = 1;
    let bad = last - from + 1;
    for (let n = 8; n < bad; n = Math.min(n * 2, last - from)) {
      if (!straight(from, from + n)) bad = n;
      else {
        good = n;
        if (n === last - from) break;
      }
    }
    while (bad - good > 1 && good < last - from) {
      const n = (good + bad) >> 1;
      if (straight(from, from + n)) good = n;
      else bad = n;
    }
    from += good;
    put(from);
  }
  return Float32Array.from(legs);
}

/**
 * Steers a ship. The engine moves it from tile to tile in right angles; this
 * finds the course behind them, heads for a point ahead on it, and turns and
 * gathers way as something heavy in water does. Speeds are in tiles a tick.
 */
export class Helm implements Point {
  x: number;
  z: number;
  yaw: number;
  speed = 0;
  /** Radians a tick, to the left when positive. */
  swing = 0;
  private readonly past = new Float32Array(PAST * 2);
  private last: number;
  private plan: Plan | null = null;
  private legs: Float32Array = new Float32Array(3);
  private leg = 0;
  /** Without a plan: how long it has gone straight, where that got it, and its way a tick. */
  private stretch = 0;
  /** The tile it makes for, where it was when that was set, and whether the way there is open water. */
  private aim: number | null = null;
  private readonly from = { x: 0, z: 0 };
  private set = 0;
  private open = false;
  private readonly now = { x: 0, z: 0, vx: 0, vz: 0 };
  private readonly at = { x: 0, z: 0 };
  private readonly goal = { x: 0, z: 0 };
  private readonly wake = new Float32Array(WAKE * 2);
  private newest = 0;
  /** Tiles sailed since the newest point of the wake. */
  private since = 0;

  constructor(private readonly width: number, private readonly wet: (tile: number) => boolean, tick: number, x: number, z: number, yaw: number) {
    this.x = this.now.x = x;
    this.z = this.now.z = z;
    this.yaw = yaw;
    this.last = tick;
    for (let i = 0; i < PAST; i++) this.past.set([x, z], i * 2);
    for (let i = 0; i < WAKE; i++) this.wake.set([x, z], i * 2);
  }

  /** Where the engine has it at a tick, and its way ahead, or at least the tile it makes for. */
  log(tick: number, x: number, z: number, plan: Plan | null, aim: number | null = null): void {
    if (plan !== this.plan) {
      this.plan = plan;
      if (plan !== null) this.legs = legsOf(plan.path, this.width, this.wet);
      this.leg = 0;
    }
    const { past, last } = this;
    const steps = tick - last;
    if (steps <= 0) return;
    const from = (last % PAST) * 2;
    const x0 = past[from];
    const z0 = past[from + 1];
    for (let k = Math.max(1, steps - PAST + 1); k <= steps; k++) {
      const i = ((last + k) % PAST) * 2;
      past[i] = x0 + ((x - x0) * k) / steps;
      past[i + 1] = z0 + ((z - z0) * k) / steps;
    }
    this.last = tick;
    if (plan === null) this.guess(steps, x, z, aim);
  }

  /** Whether nothing but water lies between a place and a tile. */
  private clear(x: number, z: number, tile: number): boolean {
    const dx = (tile % this.width) + 0.5 - x;
    const dz = Math.floor(tile / this.width) + 0.5 - z;
    const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 1.5);
    for (let i = 1; i < n; i++)
      if (!this.wet(Math.floor(z + (dz * i) / n) * this.width + Math.floor(x + (dx * i) / n))) return false;
    return true;
  }

  /** The longest straight stretch that ends here says where it is off to, unless its goal is in plain sight. */
  private guess(ticks: number, px: number, pz: number, aim: number | null): void {
    const { past, last, now } = this;
    let x = 0;
    let z = 0;
    let vx = 0;
    let vz = 0;
    for (const n of STRETCHES) {
      // The steady way that fits these ticks best.
      let sx = 0;
      let sz = 0;
      let mx = 0;
      let mz = 0;
      for (let k = 0; k <= n; k++) {
        const i = ((last - k + PAST) % PAST) * 2;
        sx += (n / 2 - k) * past[i];
        sz += (n / 2 - k) * past[i + 1];
        mx += past[i];
        mz += past[i + 1];
      }
      const all = (n * (n + 1) * (n + 2)) / 12;
      const ax = mx / (n + 1) + ((sx / all) * n) / 2;
      const az = mz / (n + 1) + ((sz / all) * n) / 2;
      let k = 0;
      if (n > STRETCHES[0])
        for (; k <= n; k++) {
          const i = ((last - k + PAST) % PAST) * 2;
          const dx = past[i] - ax + (sx / all) * k;
          const dz = past[i + 1] - az + (sz / all) * k;
          if (dx * dx + dz * dz > HALF * HALF) break;
        }
      if (n > STRETCHES[0] && k <= n) break;
      x = ax;
      z = az;
      vx = sx / all;
      vz = sz / all;
      this.stretch = n;
    }
    if (aim !== this.aim || (!this.open && last % 8 === 0)) {
      this.aim = aim;
      this.open = aim !== null && this.clear(px, pz, aim);
      this.from.x = px;
      this.from.z = pz;
      this.set = last;
    }
    if (aim !== null && this.open) {
      // With open water ahead it goes straight, in right angles of a tile a step.
      const { from } = this;
      const dx = (aim % this.width) + 0.5 - from.x;
      const dz = Math.floor(aim / this.width) + 0.5 - from.z;
      const all = Math.max(1, Math.abs(dx) + Math.abs(dz));
      const done = Math.abs(px - from.x) + Math.abs(pz - from.z);
      const lx = from.x + (dx / all) * done;
      const lz = from.z + (dz / all) * done;
      if ((lx - px) ** 2 + (lz - pz) ** 2 > STRAY * STRAY || done > all) this.open = false;
      else {
        const pace = Math.abs(vx) + Math.abs(vz);
        x = lx;
        z = lz;
        vx = (dx / all) * pace;
        vz = (dz / all) * pace;
        this.stretch = last - this.set;
      }
    }
    const before = ((last - 4 + PAST) % PAST) * 2;
    if (past[before] === px && past[before + 1] === pz) {
      // At rest.
      x = px;
      z = pz;
      vx = vz = 0;
    }
    // It keeps to what it thought before, the less so the more that was wrong.
    now.x += now.vx * ticks;
    now.z += now.vz * ticks;
    const wrong = Math.hypot(x - now.x, z - now.z) + 6 * Math.hypot(vx - now.vx, vz - now.vz);
    const k = Math.min(1, EASE + wrong / 9);
    now.x += (x - now.x) * k;
    now.z += (z - now.z) * k;
    now.vx += (vx - now.vx) * k;
    now.vz += (vz - now.vz) * k;
  }

  /** Where it is at any tick, as far as anyone knows. */
  private tile(tick: number): Point {
    const { at, plan, past, last, now } = this;
    if (plan !== null && (tick >= plan.startTick || tick > last)) {
      const { legs } = this;
      const step = Math.max(0, (tick - plan.startTick) / Math.max(1, plan.ticksPerStep));
      let i = this.leg;
      while (i > 0 && legs[i] > step) i -= 3;
      while (i + 6 < legs.length && legs[i + 3] <= step) i += 3;
      this.leg = i;
      if (i + 3 >= legs.length) {
        at.x = legs[i + 1];
        at.z = legs[i + 2];
        return at;
      }
      const t = Math.min(1, (step - legs[i]) / (legs[i + 3] - legs[i]));
      at.x = legs[i + 1] + (legs[i + 4] - legs[i + 1]) * t;
      at.z = legs[i + 2] + (legs[i + 5] - legs[i + 2]) * t;
      return at;
    }
    if (tick > last - this.stretch) {
      at.x = now.x + now.vx * (tick - last);
      at.z = now.z + now.vz * (tick - last);
      return at;
    }
    const i = ((Math.max(tick, last - PAST + 1) + PAST) % PAST) * 2;
    at.x = past[i];
    at.z = past[i + 1];
    return at;
  }

  /** The course at a moment, in ticks: what is around it, the near most. */
  course(tick: number, out: Point): void {
    let x = 0;
    let z = 0;
    let n = 0;
    for (let j = Math.ceil(tick - SPAN); j <= tick + SPAN; j++) {
      const d = (j - tick) / SPAN;
      const w = (1 - d * d) * (1 - d * d);
      const p = this.tile(j);
      x += w * p.x;
      z += w * p.z;
      n += w;
    }
    out.x = x / n;
    out.z = z / n;
  }

  /** Puts it where it belongs, under way: for ships out of sight or just met. */
  place(now: number): void {
    const { goal } = this;
    this.course(now + 2, goal);
    const { x, z } = goal;
    this.course(now, goal);
    this.x = goal.x;
    this.z = goal.z;
    const dx = x - goal.x;
    const dz = z - goal.z;
    this.speed = Math.hypot(dx, dz) / 2;
    if (this.speed > 0.05) this.yaw = Math.atan2(dx, dz);
    this.swing = this.since = this.newest = 0;
    const apart = APART / Math.max(0.2, this.speed);
    for (let i = 0; i < WAKE; i++) {
      this.course(now - i * apart, goal);
      this.wake.set([goal.x, goal.z], ((WAKE - i) % WAKE) * 2);
    }
  }

  /** Where it was so many tiles ago, or will be if it holds its heading. */
  behind(tiles: number, out: Point): void {
    const { wake, newest, since } = this;
    if (tiles <= 0) {
      out.x = this.x - Math.sin(this.yaw) * tiles;
      out.z = this.z - Math.cos(this.yaw) * tiles;
      return;
    }
    const back = Math.min(WAKE - 1, 1 + (tiles - since) / APART);
    const k = Math.max(0, Math.floor(back));
    const at = (n: number): number => ((newest - n + 1 + WAKE) % WAKE) * 2;
    const x = k === 0 ? this.x : wake[at(k)];
    const z = k === 0 ? this.z : wake[at(k) + 1];
    const t = k === 0 ? tiles / since : back - k;
    const to = at(Math.min(WAKE - 1, k + 1));
    out.x = x + (wake[to] - x) * t;
    out.z = z + (wake[to + 1] - z) * t;
  }

  /** Sails on by `ticks`, to `now`. */
  sail(now: number, ticks: number): void {
    const n = Math.min(24, Math.max(1, Math.ceil(ticks / STEP)));
    const dt = Math.min(ticks / n, 1);
    for (let i = n - 1; i >= 0; i--) this.step(now - i * dt, dt);
  }

  private step(now: number, dt: number): void {
    const { goal } = this;
    this.course(now + AHEAD, goal);
    const dx = goal.x - this.x;
    const dz = goal.z - this.z;
    const far = Math.hypot(dx, dz);
    if (far > LOST) {
      this.place(now);
      return;
    }
    const off = turn(this.yaw, Math.atan2(dx, dz));
    // The rudder only bites when there is way on.
    const wanted = Math.max(-RUDDER, Math.min(RUDDER, off * 0.5)) * Math.min(1, far / 1.6);
    this.swing += (wanted - this.swing) * (1 - Math.exp(-dt / 0.9));
    this.yaw += this.swing * dt;
    // It slows for sharp turns, and makes its way back up after them.
    const wish = (far / AHEAD) * Math.max(0.3, Math.cos(off));
    this.speed += (wish - this.speed) * (1 - Math.exp(-dt / 1.6));
    this.x += Math.sin(this.yaw) * this.speed * dt;
    this.z += Math.cos(this.yaw) * this.speed * dt;
    this.since += this.speed * dt;
    if (this.since < APART) return;
    this.since = 0;
    this.newest = (this.newest + 1) % WAKE;
    this.wake.set([this.x, this.z], this.newest * 2);
  }
}
