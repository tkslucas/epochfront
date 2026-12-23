const DIAGONAL = 0.7071067811865476;
const BUCKETS = 2048;

/**
 * Rivers cutting into rising ground, which is what gives ranges their spurs
 * and valleys and the lowlands their drainage: dz/dt = uplift - k sqrt(A) S,
 * with A the area draining through a cell and S its slope downstream. Solved
 * implicitly from the sea up (Braun and Willett 2013) in the order a flood
 * rising from the sea reaches the cells (Barnes 2014), so any step size is
 * stable and nothing is left without a way to the sea.
 */
export class Erosion {
  /** Cells drained by each cell, itself included. */
  readonly area: Float32Array;
  /** Land cells from the sea up. */
  private readonly order: Int32Array;
  private count = 0;
  /** The cell each cell drains to, and whether that is a diagonal step. */
  private readonly receiver: Int32Array;
  private readonly slant: Uint8Array;
  private readonly next: Int32Array;
  /** 0 not reached, 1 queued, 2 taken. */
  private readonly state: Uint8Array;
  private readonly head = new Int32Array(BUCKETS);
  private readonly tail = new Int32Array(BUCKETS);

  /** Every cell on the border has to be sea. */
  constructor(
    private readonly w: number,
    private readonly h: number,
    private readonly sea: Uint8Array,
  ) {
    const n = w * h;
    this.area = new Float32Array(n);
    this.order = new Int32Array(n);
    this.receiver = new Int32Array(n);
    this.slant = new Uint8Array(n);
    this.next = new Int32Array(n);
    this.state = new Uint8Array(n);
  }

  /**
   * `steps` steps on heights `z`, which stay as they are at sea. `uplift` is
   * per step, `k` the rivers' strength per step. Rivers find their course
   * every other step: it hardly changes from one to the next.
   */
  run(
    z: Float32Array,
    uplift: Float32Array,
    k: Float32Array,
    steps: number,
  ): void {
    for (let s = 0; s < steps; s++) {
      if ((s & 1) === 0) this.route(z);
      this.cut(z, uplift, k);
    }
  }

  /** The river from a land cell, down to the sea or for `steps` cells. */
  downstream(cell: number, steps: number): number[] {
    const out = [cell];
    while (out.length < steps) {
      cell = this.receiver[cell];
      if (this.sea[cell] === 1) break;
      out.push(cell);
    }
    return out;
  }

  private route(z: Float32Array): void {
    const { w, h, sea, order, receiver, slant, next, state, area } = this;
    const { head, tail } = this;
    const n = w * h;
    const around = [-w, -1, 1, w, -w - 1, -w + 1, w - 1, w + 1];
    head.fill(-1);
    let top = 0;
    for (let i = 0; i < n; i++) {
      if (sea[i] === 1) {
        state[i] = 2;
        area[i] = 0;
      } else {
        state[i] = 0;
        area[i] = 1;
        if (z[i] > top) top = z[i];
      }
    }
    const scale = (BUCKETS - 1) / (top > 0 ? top : 1);
    // The flood starts on land beside the sea.
    for (let i = w + 1; i < n - w - 1; i++) {
      if (state[i] !== 0) continue;
      if (
        (sea[i - 1] |
          sea[i + 1] |
          sea[i - w] |
          sea[i + w] |
          sea[i - w - 1] |
          sea[i - w + 1] |
          sea[i + w - 1] |
          sea[i + w + 1]) ===
        0
      ) {
        continue;
      }
      const b = z[i] > 0 ? Math.floor(z[i] * scale) : 0;
      next[i] = -1;
      if (head[b] < 0) head[b] = i;
      else next[tail[b]] = i;
      tail[b] = i;
      state[i] = 1;
    }
    let count = 0;
    for (let b = 0; b < BUCKETS; b++) {
      for (let i = head[b]; i >= 0; i = next[i]) {
        state[i] = 2;
        order[count++] = i;
        const zi = z[i];
        let best = -Infinity;
        let down = 0;
        let diagonal = 0;
        for (let a = 0; a < 8; a++) {
          const j = i + around[a];
          const s = state[j];
          if (s === 2) {
            const drop = a < 4 ? zi - z[j] : (zi - z[j]) * DIAGONAL;
            if (drop > best) {
              best = drop;
              down = j;
              diagonal = a >> 2;
            }
          } else if (s === 0) {
            const zj = z[j];
            const own = zj > 0 ? Math.floor(zj * scale) : 0;
            const at = own > b ? own : b;
            state[j] = 1;
            next[j] = -1;
            if (head[at] < 0) head[at] = j;
            else next[tail[at]] = j;
            tail[at] = j;
          }
        }
        receiver[i] = down;
        slant[i] = diagonal;
      }
    }
    this.count = count;
    for (let c = count - 1; c >= 0; c--) {
      const i = order[c];
      area[receiver[i]] += area[i];
    }
  }

  private cut(z: Float32Array, uplift: Float32Array, k: Float32Array): void {
    const { order, receiver, slant, area, count } = this;
    for (let c = 0; c < count; c++) {
      const i = order[c];
      const f =
        k[i] * Math.sqrt(area[i]) * (slant[i] === 1 ? DIAGONAL : 1);
      z[i] = (z[i] + uplift[i] + f * z[receiver[i]]) / (1 + f);
    }
  }
}
