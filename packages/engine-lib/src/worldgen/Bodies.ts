/** The 4-connected bodies of land and water of a mask, as runs of tiles. */
export interface Bodies {
  /** Row y's runs are rowStart[y] to rowStart[y + 1]. */
  rowStart: Int32Array;
  /** Where each run starts and ends (exclusive), as cells. */
  from: Int32Array;
  to: Int32Array;
  /** The body each run belongs to. */
  body: Int32Array;
  /** 1 for land, by body. */
  land: Uint8Array;
  size: Int32Array;
  /** The largest body of water. */
  ocean: number;
}

/** Labels the bodies of cells that are and aren't 0 in `mask`. */
export function findBodies(mask: Uint8Array, w: number, h: number): Bodies {
  let capacity = 64 * h;
  let from = new Int32Array(capacity);
  let to = new Int32Array(capacity);
  let parent = new Int32Array(capacity);
  const rowStart = new Int32Array(h + 1);
  let runs = 0;
  const find = (r: number) => {
    while (parent[r] !== r) {
      parent[r] = parent[parent[r]];
      r = parent[r];
    }
    return r;
  };
  for (let y = 0; y < h; y++) {
    rowStart[y] = runs;
    if (runs + w > capacity) {
      capacity = 2 * capacity + w;
      const grow = (a: Int32Array) => {
        const b = new Int32Array(capacity);
        b.set(a);
        return b;
      };
      from = grow(from);
      to = grow(to);
      parent = grow(parent);
    }
    const end = (y + 1) * w;
    let above = y > 0 ? rowStart[y - 1] : 0;
    const lastAbove = rowStart[y];
    for (let i = y * w; i < end;) {
      const kind = mask[i] !== 0;
      const start = i;
      do i++;
      while (i < end && (mask[i] !== 0) === kind);
      from[runs] = start;
      to[runs] = i;
      parent[runs] = runs;
      // Join the runs of the same kind above; runs alternate in kind.
      while (above < lastAbove && to[above] + w <= start) above++;
      for (let a = above; a < lastAbove && from[a] + w < i; a++) {
        if ((mask[from[a]] !== 0) !== kind) continue;
        const p = find(a);
        const q = find(runs);
        if (p < q) parent[q] = p;
        else parent[p] = q;
      }
      runs++;
    }
  }
  rowStart[h] = runs;
  const body = new Int32Array(runs);
  const land: number[] = [];
  const size: number[] = [];
  for (let r = 0; r < runs; r++) {
    // A body's first run is its root, so it is numbered before the rest.
    if (parent[r] === r) {
      body[r] = size.length;
      size.push(0);
      land.push(mask[from[r]] !== 0 ? 1 : 0);
    } else body[r] = body[find(r)];
    size[body[r]] += to[r] - from[r];
  }
  let ocean = -1;
  for (let b = 0; b < size.length; b++) {
    if (land[b] === 0 && (ocean < 0 || size[b] > size[ocean])) ocean = b;
  }
  return {
    rowStart,
    from,
    to,
    body,
    land: Uint8Array.from(land),
    size: Int32Array.from(size),
    ocean,
  };
}

/** Calls `fn` for every run of the bodies `pick` accepts. */
export function eachRun(
  b: Bodies,
  pick: (body: number) => boolean,
  fn: (from: number, to: number, body: number) => void,
): void {
  const wanted = Uint8Array.from(b.size, (_, id) => (pick(id) ? 1 : 0));
  const runs = b.rowStart[b.rowStart.length - 1];
  for (let r = 0; r < runs; r++) {
    if (wanted[b.body[r]] === 1) fn(b.from[r], b.to[r], b.body[r]);
  }
}
